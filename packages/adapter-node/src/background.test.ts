import { createLogger } from "@pagewell/core";
import { memoryLogSink } from "@pagewell/core/ports";
import { describe, expect, it } from "vitest";
import { nodeBackground } from "./background.js";

describe("nodeBackground", () => {
  it("waits for every task on drain and logs a failed one instead of throwing", async () => {
    const { sink, entries } = memoryLogSink();
    const background = nodeBackground(createLogger("bg", sink));
    let done = false;
    background.run(new Promise((resolve) => setTimeout(resolve, 10)).then(() => (done = true)));
    background.run(Promise.reject(new Error("webhook down")));
    await background.drain();
    expect(done).toBe(true);
    expect(entries.map((e) => e.level)).toEqual(["error"]);
  });
});
