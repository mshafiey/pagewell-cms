import { spawn } from "node:child_process";
import { once } from "node:events";
import { existsSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { withTempFolder } from "./temp-folder.js";

const MODULE = new URL("./temp-folder.ts", import.meta.url).href;
/** Prints its folder and then waits for a signal. */
const WAITING = `import { withTempFolder } from ${JSON.stringify(MODULE)};
  await withTempFolder(async (folder) => {
    console.log(folder);
    await new Promise((done) => setTimeout(done, 60_000));
  });`;

describe("withTempFolder", () => {
  it.each(["SIGINT", "SIGTERM"] as const)("removes the folder on %s and ends as usual", async (signal) => {
    const child = spawn(process.execPath, ["--input-type=module", "-e", WAITING]);
    const [printed] = (await once(child.stdout, "data")) as [Buffer];
    const folder = printed.toString().trim();
    expect(existsSync(folder)).toBe(true);
    child.kill(signal);
    expect(await once(child, "exit")).toEqual([null, signal]);
    expect(existsSync(folder)).toBe(false);
  });

  it("removes the folder and its signal handlers after an error", async () => {
    const before = process.listenerCount("SIGINT");
    let folder = "";
    const failing = withTempFolder(async (path) => {
      folder = path;
      throw new Error("stopped");
    });
    await expect(failing).rejects.toThrow("stopped");
    expect(existsSync(folder)).toBe(false);
    expect(process.listenerCount("SIGINT")).toBe(before);
  });
});
