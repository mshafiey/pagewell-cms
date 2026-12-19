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

  it("shows a placeholder page at /admin with no script allowed", async () => {
    const res = await get("/admin/oauth/authorize");
    expect(res?.status).toBe(200);
    expect(res?.headers.get("content-security-policy")).toContain("default-src 'none'");
    expect(await get("/administrator")).toBeNull();
  });
});
