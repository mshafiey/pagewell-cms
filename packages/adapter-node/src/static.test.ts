import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { diskAssets } from "./assets.js";
import { serveStatic } from "./static.js";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "pw-assets-"));
  await mkdir(join(dir, "assets/fonts"), { recursive: true });
  await writeFile(join(dir, "assets/ui.js"), "export {};");
  await writeFile(join(dir, "assets/fonts/inter.woff2"), "font");
  await writeFile(join(dir, "secret.txt"), "outside");
});
afterAll(() => rm(dir, { recursive: true, force: true }));

const get = (path: string, method = "GET") =>
  serveStatic(new Request(`http://localhost${path}`, { method }), diskAssets(join(dir, "assets")));

describe("diskAssets", () => {
  it("reads files inside its folder and nothing outside", async () => {
    const assets = diskAssets(join(dir, "assets"));
    expect(await assets.read("fonts/inter.woff2")).not.toBeNull();
    for (const path of [
      "../secret.txt",
      "fonts/../../secret.txt",
      "/etc/hostname",
      ".hidden",
      "fonts\\inter.woff2",
    ]) {
      expect(await assets.read(path), path).toBeNull();
    }
    expect(await assets.read("missing.js")).toBeNull();
  });
});

describe("serveStatic", () => {
  it("serves the page script and a font with their types", async () => {
    const script = await get("/ui.js");
    expect(script?.headers.get("content-type")).toBe("text/javascript; charset=utf-8");
    expect(await script?.text()).toBe("export {};");
    const font = await get("/fonts/inter.woff2");
    expect(font?.headers.get("content-type")).toBe("font/woff2");
    expect(font?.headers.get("x-content-type-options")).toBe("nosniff");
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

describe("serveStatic with the admin app", () => {
  const admin = (path: string, method = "GET") =>
    serveStatic(
      new Request(`http://localhost${path}`, { method }),
      diskAssets(join(dir, "assets")),
      diskAssets(join(dir, "admin")),
    );
  beforeAll(async () => {
    await mkdir(join(dir, "admin"), { recursive: true });
    await writeFile(join(dir, "admin/index.html"), "<pw-root></pw-root>");
    await writeFile(join(dir, "admin/main-AB12_c-.js"), "boot();");
  });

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
