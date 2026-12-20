import { afterEach, describe, expect, it } from "vitest";
import { tempProject } from "./cli.test-utils.js";
import { CliError, loadProjectConfig } from "./config.js";

let remove = async () => {};
afterEach(() => remove());

async function project(config: string | null) {
  const p = await tempProject(config);
  remove = p.remove;
  return p.dir;
}

describe("loadProjectConfig", () => {
  it("loads a TypeScript config and fills in no plugins", async () => {
    const dir = await project('const c: { platform: "node" } = { platform: "node" };\nexport default c;\n');
    const loaded = await loadProjectConfig(dir);
    expect(loaded).toEqual({ file: "pagewell.config.ts", config: { platform: "node", plugins: [] } });
  });

  it("says to run in a project folder when there is no config", async () => {
    const dir = await project(null);
    await expect(loadProjectConfig(dir)).rejects.toThrow(/No pagewell.config.ts here/);
  });

  it("names the field when the platform is unknown", async () => {
    const dir = await project('export default { platform: "mainframe" };\n');
    await expect(loadProjectConfig(dir)).rejects.toThrow(/pagewell.config.ts: platform: /);
  });

  it("refuses unknown keys and things that are not plugins", async () => {
    const extra = await project('export default { platform: "node", secret: "x" };\n');
    await expect(loadProjectConfig(extra)).rejects.toBeInstanceOf(CliError);
    await remove();
    const bad = await project('export default { platform: "node", plugins: ["analytics"] };\n');
    await expect(loadProjectConfig(bad)).rejects.toThrow(/plugins.0: Not a plugin/);
  });

  it("reports a config that does not load", async () => {
    const dir = await project("export default {\n");
    await expect(loadProjectConfig(dir)).rejects.toThrow(/could not be loaded/);
  });
});
