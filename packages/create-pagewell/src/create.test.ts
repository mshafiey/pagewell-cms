import { existsSync, readFileSync, statSync } from "node:fs";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { packageManager, parseCreateArgs, writeProject } from "./create.js";

let base = "";
beforeEach(async () => {
  base = await mkdtemp(join(tmpdir(), "pw-create-"));
});
afterEach(() => rm(base, { recursive: true, force: true }));

const read = (dir: string, file: string) => readFileSync(join(dir, file), "utf8");

describe("parseCreateArgs", () => {
  it("defaults to node and installing", () => {
    expect(parseCreateArgs(["my-site"])).toEqual({ folder: "my-site", platform: "node", install: true });
    expect(parseCreateArgs(["my-site", "--no-install"])).toMatchObject({ install: false });
  });

  it("exits 2 on wrong use", () => {
    for (const argv of [[], ["a", "b"], ["a", "--platform", "mainframe"], ["a", "--colour"]]) {
      expect(() => parseCreateArgs(argv), argv.join(" ")).toThrow(expect.objectContaining({ code: 2 }));
    }
  });
});

describe("writeProject", () => {
  it("writes the project with the dotfiles, the name and pinned versions", () => {
    const folder = join(base, "my-site");
    const { files } = writeProject({ folder, platform: "node", install: false }, "0.3.1");
    for (const file of [
      "AGENTS.md",
      "CLAUDE.md",
      "README.md",
      ".gitignore",
      ".env.example",
      ".claude/settings.json",
    ]) {
      expect(existsSync(join(folder, file)), file).toBe(true);
    }
    expect(files).toBe(9);
    const pkg = JSON.parse(read(folder, "package.json"));
    expect(pkg).toMatchObject({ name: "my-site", private: true, scripts: { dev: "pagewell dev" } });
    expect(pkg.dependencies).toEqual({ "@pagewell/cli": "^0.3.1", "@pagewell/adapter-node": "^0.3.1" });
    expect(read(folder, "pagewell.config.ts")).toContain('platform: "node"');
    expect(read(folder, "README.md")).toMatch(/^# my-site/);
    expect(read(folder, "CLAUDE.md")).toBe("@AGENTS.md\n");
  });

  it("writes a random local secret only to the gitignored .env", () => {
    const folder = join(base, "site");
    writeProject({ folder, platform: "node", install: false }, "0.0.0");
    const env = read(folder, ".env");
    expect(env).toMatch(/^PAGEWELL_SECRET=[\w-]{43}$/m);
    expect(statSync(join(folder, ".env")).mode & 0o077).toBe(0);
    expect(read(folder, ".gitignore")).toMatch(/^\.env$/m);
    expect(read(folder, ".env.example")).toMatch(/^PAGEWELL_SECRET=$/m);
    expect(read(folder, ".claude/settings.json")).toContain('"Read(.env)"');
  });

  it("refuses a folder that is not empty and writes nothing", async () => {
    const folder = join(base, "taken");
    await mkdir(folder);
    await writeFile(join(folder, "notes.txt"), "mine");
    expect(() => writeProject({ folder, platform: "node", install: false })).toThrow(/not empty/);
    expect(existsSync(join(folder, "package.json"))).toBe(false);
  });

  it("refuses a folder name that cannot be a package name", () => {
    expect(() => writeProject({ folder: join(base, "My Site"), platform: "node", install: false })).toThrow(
      /cannot be a package name/,
    );
  });
});

describe("packageManager", () => {
  it("reads the package manager from npm's user agent", () => {
    expect(packageManager("pnpm/12.0.0 npm/? node/v22.18.0")).toBe("pnpm");
    expect(packageManager("npm/11.0.0 node/v22.18.0")).toBe("npm");
    expect(packageManager("")).toBe("npm");
  });
});
