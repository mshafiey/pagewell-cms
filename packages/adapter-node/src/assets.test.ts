import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { diskAssets } from "./assets.js";

let dir: string;
beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), "pw-assets-"));
  await mkdir(join(dir, "assets/fonts"), { recursive: true });
  await writeFile(join(dir, "assets/fonts/inter.woff2"), "font");
  await writeFile(join(dir, "assets/ui.js"), "shipped");
  await mkdir(join(dir, "own"));
  await writeFile(join(dir, "own/ui.js"), "own");
  await writeFile(join(dir, "secret.txt"), "outside");
});
afterAll(() => rm(dir, { recursive: true, force: true }));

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

  it("reads several folders as one, the first one that has the file", async () => {
    const assets = diskAssets([join(dir, "own"), join(dir, "assets")]);
    const text = async (path: string) => new TextDecoder().decode((await assets.read(path)) ?? undefined);
    expect(await text("ui.js")).toBe("own");
    expect(await text("fonts/inter.woff2")).toBe("font");
    expect(await assets.read("../secret.txt")).toBeNull();
  });
});
