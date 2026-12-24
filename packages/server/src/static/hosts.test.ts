import { memoryAssets } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { serveStatic } from "./static.js";

const config = { adminOrigin: "https://admin.site.test", siteOrigin: "https://site.test" };
const admin = memoryAssets({
  "index.html": '<head><base href="/admin/"></head><pw-root></pw-root>',
  "main-AB12.js": "boot();",
});
const site = memoryAssets({ "ui.js": "export {};" });
const ask = (url: string, method = "GET") =>
  serveStatic(new Request(url, { method }), site, admin, { config });

describe("the admin at its own address", () => {
  it("has its screens at the root, and names the website in the page", async () => {
    for (const path of ["/", "/posts", "/media", "/oauth/authorize?client_id=a", "/en/about/"]) {
      const res = await ask(`https://admin.site.test${path}`);
      expect(res?.status, path).toBe(200);
      expect(res?.headers.get("x-robots-tag")).toBe("noindex");
      expect(await res?.text()).toContain(
        '<base href="/"><meta name="pw-site" content="https://site.test"></head>',
      );
    }
  });

  it("serves the app's files and the files a preview needs", async () => {
    expect(await (await ask("https://admin.site.test/main-AB12.js"))?.text()).toBe("boot();");
    expect(await (await ask("https://admin.site.test/ui.js"))?.text()).toBe("export {};");
    expect((await ask("https://admin.site.test/robots.txt"))?.status).toBe(404);
  });

  it("leaves the API, MCP, sign-in of AI apps, photos and private links to the server", async () => {
    const paths = ["/api/admin/posts", "/mcp", "/oauth/token", "/oauth/register", "/media/a.webp"];
    paths.push("/.well-known/oauth-protected-resource", "/upload/token", "/preview/theme/token");
    for (const path of paths) expect(await ask(`https://admin.site.test${path}`), path).toBeNull();
  });

  it("knows its address behind a proxy that speaks plain http", async () => {
    expect((await ask("http://admin.site.test/posts"))?.status).toBe(200);
  });
});

describe("the website beside it", () => {
  it("sends the old admin addresses on, with their query and method", async () => {
    const moves = {
      "/admin": "/",
      "/admin/": "/",
      "/admin/posts?status=draft": "/posts?status=draft",
      "/mcp": "/mcp",
      "/oauth/authorize?client_id=a": "/oauth/authorize?client_id=a",
      "/preview/theme/token": "/preview/theme/token",
      "/.well-known/oauth-protected-resource/mcp": "/.well-known/oauth-protected-resource/mcp",
    };
    for (const [from, to] of Object.entries(moves)) {
      const res = await ask(`https://site.test${from}`, from === "/mcp" ? "POST" : "GET");
      expect(res?.status, from).toBe(308);
      expect(res?.headers.get("location")).toBe(`https://admin.site.test${to}`);
    }
  });

  it("never leads to another host", async () => {
    for (const host of ["site.test", "evil.test"]) {
      const to = (await ask(`https://${host}/admin//evil.test/x`))?.headers.get("location") ?? "";
      expect(new URL(to).host).toBe("admin.site.test");
    }
  });

  it("does not answer the admin API, and leaves pages and forms to the server", async () => {
    expect((await ask("https://site.test/api/admin/posts"))?.status).toBe(404);
    expect((await ask("https://site.test/api/admin/auth/login", "POST"))?.status).toBe(404);
    for (const path of ["/", "/en/", "/administrator", "/api/public/feed", "/media/a.webp"])
      expect(await ask(`https://site.test${path}`), path).toBeNull();
  });
});

it("one address for both stays as it was", async () => {
  const one = { config: { adminOrigin: "https://site.test" } };
  const get = (path: string) => serveStatic(new Request(`https://site.test${path}`), site, admin, one);
  expect(await (await get("/admin/posts"))?.text()).toContain('<base href="/admin/">');
  expect(await get("/mcp")).toBeNull();
  expect(await get("/")).toBeNull();
});
