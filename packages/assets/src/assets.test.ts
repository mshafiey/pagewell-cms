import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { gzipSync } from "node:zlib";
import { ALL_FONT_FILES } from "@pagewell/render";
import { describe, expect, it } from "vitest";
import { ASSETS_DIR } from "./index.js";

const read = (name: string) => readFileSync(join(ASSETS_DIR, name), "utf8");

describe("the assets folder", () => {
  it("holds every font file the renderer links, with the font licence", () => {
    for (const file of ALL_FONT_FILES) expect(existsSync(join(ASSETS_DIR, "fonts", file)), file).toBe(true);
    expect(read("fonts/OFL.txt")).toContain("SIL OPEN FONT LICENSE");
  });

  it("holds a small icon that loads and runs nothing", () => {
    const icon = read("favicon.svg");
    expect(icon.length).toBeLessThan(512);
    expect(icon).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg"/);
    expect(icon).not.toMatch(/<script|href|\son\w+=/);
  });

  it("keeps the two page scripts small", () => {
    const size = gzipSync(read("ui.js")).length + gzipSync(read("forms.js")).length;
    expect(size).toBeLessThan(4096);
  });

  it("loads scripts from no other host than the bot check's", () => {
    const hosts = [...`${read("ui.js")}${read("forms.js")}`.matchAll(/https:\/\/([a-z0-9.-]+)/g)].map(
      (m) => m[1],
    );
    expect(new Set(hosts)).toEqual(new Set(["challenges.cloudflare.com"]));
  });
});
