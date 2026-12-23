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
    expect(pkg).toMatchObject({
      name: "my-site",
      private: true,
      scripts: { dev: "pagewell dev", start: "pagewell start" },
    });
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

  it("writes a Cloudflare project: Worker, Wrangler config, wrangler scripts and a local .dev.vars", () => {
    const folder = join(base, "edge-site");
    writeProject({ folder, platform: "cloudflare", install: false }, "0.3.1");
    const pkg = JSON.parse(read(folder, "package.json"));
    expect(pkg.dependencies).toEqual({ "@pagewell/cli": "^0.3.1", "@pagewell/adapter-cloudflare": "^0.3.1" });
    expect(Object.keys(pkg.devDependencies)).toEqual(["wrangler"]);
    expect(pkg.scripts.deploy).toBe(
      "pagewell build && wrangler d1 migrations apply DB --remote && wrangler deploy",
    );
    expect(read(folder, "wrangler.jsonc")).toContain('"name": "edge-site"');
    expect(read(folder, "src/worker.ts")).toContain("createWorker");
    expect(read(folder, "pagewell.config.ts")).toContain('platform: "cloudflare"');
    expect(read(folder, ".dev.vars")).toMatch(/^PAGEWELL_SECRET=[\w-]{43}$/m);
    expect(statSync(join(folder, ".dev.vars")).mode & 0o077).toBe(0);
    expect(existsSync(join(folder, ".env"))).toBe(false);
    expect(read(folder, ".gitignore")).toMatch(/^\.dev\.vars$/m);
    expect(read(folder, ".claude/settings.json")).toContain('"Read(.dev.vars)"');
    expect(read(folder, "wrangler.jsonc")).not.toMatch(/SECRET"\s*:/);
  });

  it("writes the workflow that puts the site online, the same job as sites from git call", () => {
    const folder = join(base, "edge-site");
    writeProject({ folder, platform: "cloudflare", install: false }, "0.3.1");
    const jobOf = (workflow: string) => workflow.slice(workflow.indexOf("\njobs:"));
    const ours = readFileSync(new URL("../../../.github/workflows/go-live.yml", import.meta.url), "utf8");
    const workflow = read(folder, ".github/workflows/go-live.yml");
    expect(workflow).toContain("workflow_dispatch:");
    expect(jobOf(workflow)).toContain("npx --no -- pagewell cloudflare-setup --secrets-file");
    expect(jobOf(workflow)).toBe(jobOf(ours));
    // Every action is pinned to a commit: a token passes through this job.
    for (const [, version] of workflow.matchAll(/uses: \S+@(\S+)/g))
      expect(version).toMatch(/^[0-9a-f]{40}$/);
    expect(read(folder, "AGENTS.md")).toMatch(/workflow go live .*No: the person runs it/);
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
