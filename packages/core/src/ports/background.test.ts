import { describe, expect, it } from "vitest";
import { collectingBackground } from "./background.js";

describe("collectingBackground", () => {
  it("waits for every task and says how each ended", async () => {
    const background = collectingBackground();
    background.run(Promise.resolve("stored"));
    background.run(Promise.reject(new Error("cache down")));
    const results = await background.settle();
    expect(results[0]).toEqual({ status: "fulfilled", value: "stored" });
    expect(results[1]).toMatchObject({ status: "rejected", reason: { message: "cache down" } });
  });

  it("also waits for tasks that a task starts", async () => {
    const background = collectingBackground();
    const done: string[] = [];
    background.run(
      Promise.resolve().then(() => {
        background.run(Promise.resolve().then(() => done.push("inner")));
      }),
    );
    expect(await background.settle()).toHaveLength(2);
    expect(done).toEqual(["inner"]);
  });
});
