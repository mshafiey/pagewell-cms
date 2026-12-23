import { afterEach, describe, expect, it } from "vitest";
import { tempProject } from "./cli.test-utils.js";
import { projectWrangler } from "./wrangler.js";
import { fakeWrangler } from "./wrangler.test-utils.js";

const removes: (() => Promise<void>)[] = [];
afterEach(async () => {
  for (const remove of removes.splice(0)) await remove();
});

/** A project whose "Wrangler" is this script: it shows what arrives and how a failure is read. */
async function projectWith(script: string) {
  const p = await tempProject();
  removes.push(p.remove);
  await fakeWrangler(p.dir, script);
  return p.dir;
}

describe("projectWrangler", () => {
  it("passes every argument as it is, with the target", async () => {
    const dir = await projectWith("console.log(JSON.stringify(process.argv.slice(2)))");
    const odd = `a "b" $(c) ; 'd' & %e%`;
    expect(JSON.parse(await projectWrangler(dir, "remote").run("kv", odd))).toEqual(["kv", odd, "--remote"]);
  });

  it("gives the reason of a JSON answer or of the first error line, without control characters", async () => {
    const json = await projectWith(
      `console.log(JSON.stringify({ error: { text: 'no "such"\\u001b table' } }, null, 2)); process.exit(1)`,
    );
    await expect(projectWrangler(json, "local").query("SELECT secret")).rejects.toThrow(
      /^wrangler d1 execute DB failed: no "such" {2}table$/,
    );
    const text = await projectWith(
      `console.error("\\x1b[31mX \\x1b[41;31m[\\x1b[41;97mERROR\\x1b[41;31m]\\x1b[0m Not signed in\\nmore"); process.exit(1)`,
    );
    await expect(projectWrangler(text, "local").run("r2")).rejects.toThrow(/failed: Not signed in$/);
  });

  it("has a reason when the JSON answer is broken", async () => {
    const dir = await projectWith(`console.log('"text": "bad \\\\q"'); process.exit(1)`);
    await expect(projectWrangler(dir, "local").run("d1")).rejects.toThrow(/failed: it gave no reason$/);
  });

  it("turns off Wrangler's log file, which would keep every answer", async () => {
    const dir = await projectWith("console.log(process.env.WRANGLER_WRITE_LOGS)");
    expect((await projectWrangler(dir, "local").run("d1")).trim()).toBe("false");
  });
});
