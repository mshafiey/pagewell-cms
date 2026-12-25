import { memoryAssets } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { serveStatic } from "./static.js";

const site = memoryAssets({ "ui.js": "export {};", "fonts/inter.woff2": "font", "favicon.svg": "<svg/>" });
const get = (path: string, method = "GET") =>
  serveStatic(new Request(`http://localhost${path}`, { method }), site);

describe("serveStatic", () => {
  it("serves the page script and a font with their types", async () => {
    const script = await get("/ui.js");
    expect(script?.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(await script?.text()).toBe("export {};");
    const font = await get("/fonts/inter.woff2");
    expect(font?.headers.get("content-type")).toBe("font/woff2");
    expect(font?.headers.get("x-content-type-options")).toBe("nosniff");
  });

  it("serves the site's icon as an SVG picture", async () => {
    const icon = await get("/favicon.svg");
    expect(icon?.headers.get("content-type")).toBe("image/svg+xml");
    expect(await icon?.text()).toBe("<svg/>");
  });

  it("answers 404 for a missing file and leaves other paths to the server", async () => {
    expect((await get("/forms.js"))?.status).toBe(404);
    expect(await get("/fonts/../secret.txt")).toBeNull();
    expect(await get("/en/")).toBeNull();
    expect(await get("/ui.js", "POST")).toBeNull();
  });

  it("shows a placeholder page at /admin with no script allowed when the admin is not installed", async () => {
    const res = await get("/admin/oauth/authorize");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await get("/administrator")).toBeNull();
  });
});

describe("the files of an app's own admin page", () => {
  const files = memoryAssets({ "app-pages/shop/main.js": "export {};", "app-pages/shop/main.css": "p{}" });
  const own = { adminOrigin: "https://admin.shop.example", siteOrigin: "https://shop.example" };
  const read = (address: string, config = own) =>
    serveStatic(new Request(address), files, memoryAssets({ "index.html": "<pw-root></pw-root>" }), {
      config,
    });

  it("are served on the admin's address, and checked again at every visit", async () => {
    const script = await read(`${own.adminOrigin}/app-pages/shop/main.js`);
    expect(await script?.text()).toBe("export {};");
    expect(script?.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(script?.headers.get("cache-control")).toBe("no-cache");
    const style = await read(`${own.adminOrigin}/app-pages/shop/main.css`);
    expect(style?.headers.get("content-type")).toBe("text/css; charset=utf-8");
    const one = { adminOrigin: own.siteOrigin, siteOrigin: own.siteOrigin };
    expect((await read(`${own.siteOrigin}/app-pages/shop/main.js`, one))?.status).toBe(200);
  });

  it("are not on the website's own address, and nothing else in the folder is served", async () => {
    expect(await read(`${own.siteOrigin}/app-pages/shop/main.js`)).toBeNull();
    for (const path of ["shop/none.js", "shop/main.js.map", "shop/a/b.js", "../main.js"])
      expect((await read(`${own.adminOrigin}/app-pages/${path}`))?.status, path).toBe(404);
  });
});

describe("serveStatic with the admin app", () => {
  const admin = (path: string, method = "GET") =>
    serveStatic(
      new Request(`http://localhost${path}`, { method }),
      site,
      memoryAssets({ "index.html": "<pw-root></pw-root>", "main-AB12_c-.js": "boot();" }),
    );

  it("serves the app page for every app route, with a CSP that allows only its own scripts", async () => {
    for (const path of ["/admin/", "/admin/login", "/admin/pages/01ABC/edit"]) {
      const res = await admin(path);
      expect(await res?.text(), path).toBe("<pw-root></pw-root>");
      expect(res?.headers.get("content-security-policy")).toContain("script-src 'self';");
      expect(res?.headers.get("cache-control")).toBe("no-cache");
    }
  });

  it("moves /admin to /admin/", async () => {
    const res = await admin("/admin");
    expect(res?.status).toBe(308);
    expect(res?.headers.get("location")).toBe("/admin/");
  });

  it("serves a built file with a long cache and answers 404 for a missing or nested one", async () => {
    const script = await admin("/admin/main-AB12_c-.js");
    expect(script?.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(script?.headers.get("cache-control")).toContain("immutable");
    expect((await admin("/admin/missing.js"))?.status).toBe(404);
    expect((await admin("/admin/x/../../secret.txt"))?.status).not.toBe(200);
    expect((await admin("/admin/%2e%2e/secret.txt"))?.status).not.toBe(200);
  });

  it("leaves POST requests to the server", async () => {
    expect(await admin("/admin/login", "POST")).toBeNull();
  });
});
