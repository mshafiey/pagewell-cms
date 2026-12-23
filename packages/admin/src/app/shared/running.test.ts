import { describe, expect, it } from "vitest";
import { Running } from "./running";

describe("Running (22.8)", () => {
  it("names the action while it runs, also when it fails", async () => {
    const running = new Running();
    let finish = () => {};
    const work = running.run("save", () => new Promise<void>((r) => (finish = r)));
    expect(running.is("save")).toBe(true);
    expect(running.is("publish")).toBe(false);
    expect(running.is()).toBe(true);
    finish();
    await work;
    expect(running.is()).toBe(false);
    await expect(running.run("save", () => Promise.reject(new Error("no")))).rejects.toThrow("no");
    expect(running.is()).toBe(false);
  });

  it("a run inside a run gives the name back to the outer one", async () => {
    const running = new Running();
    const seen: boolean[] = [];
    await running.run("publish", async () => {
      await running.run("autosave", async () => {});
      seen.push(running.is("publish"));
    });
    expect(seen).toEqual([true]);
  });
});
