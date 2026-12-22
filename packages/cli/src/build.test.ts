import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { build } from "./build.js";
import { lines, tempProject } from "./cli.test-utils.js";

const cleanup: Array<() => Promise<void>> = [];
afterEach(async () => {
  for (const step of cleanup.splice(0)) await step();
});

async function cloudflareProject() {
  const project = await tempProject('export default { platform: "cloudflare" };\n');
  cleanup.push(project.remove);
  return project.dir;
}

describe("build", () => {
  it("writes the static files and one migration file per core migration, core first", async () => {
    const dir = await cloudflareProject();
    const printed = lines();
    expect(await build(dir, printed.out)).toBe(0);
    for (const file of ["ui.js", "forms.js", "favicon.svg", "fonts/inter.woff2"])
      expect(existsSync(join(dir, "public", file)), file).toBe(true);
    const files = readdirSync(join(dir, "migrations")).sort();
    expect(files[0]).toBe("0-core.0000_baseline.sql");
    const script = readFileSync(join(dir, "migrations", files[0] ?? ""), "utf8");
    expect(script).toContain(
      "INSERT INTO pw_migrations (scope, id, checksum, applied_at) VALUES ('core', '0000_baseline'",
    );
    expect(printed.text()).toContain(`(${files.length} new migration files)`);
  });

  it("keeps migration files that exist, since Wrangler applies each name once", async () => {
    const dir = await cloudflareProject();
    await build(dir, lines().out);
    const file = join(dir, "migrations", "0-core.0000_baseline.sql");
    const before = readFileSync(file, "utf8");
    const printed = lines();
    await build(dir, printed.out);
    expect(readFileSync(file, "utf8")).toBe(before);
    expect(printed.text()).toContain("(0 new migration files)");
  });

  it("never empties a public/ folder it did not write", async () => {
    const dir = await cloudflareProject();
    mkdirSync(join(dir, "public"));
    writeFileSync(join(dir, "public", "mine.txt"), "mine");
    await expect(build(dir, lines().out)).rejects.toThrow("Move your files to assets/");
    expect(readFileSync(join(dir, "public", "mine.txt"), "utf8")).toBe("mine");
  });

  it("is refused for a site on Node", async () => {
    const project = await tempProject();
    cleanup.push(project.remove);
    await expect(build(project.dir, lines().out)).rejects.toThrow('build is for platform "cloudflare"');
  });
});
