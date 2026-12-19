import { describe, expect, it } from "vitest";
import { createHooks } from "./hooks.js";
import { createLogger } from "./logger.js";

type Events = { "post.saved": { id: string }; "page.saved": { id: string } };

function setup() {
  const lines: string[] = [];
  const log = createLogger("req-1", (_level, line) => lines.push(line));
  return { hooks: createHooks<Events>(log), lines };
}

describe("hooks bus", () => {
  it("runs handlers in registration order, awaiting each one", async () => {
    const { hooks } = setup();
    const calls: string[] = [];
    hooks.on("post.saved", async () => {
      for (let i = 0; i < 5; i++) await Promise.resolve();
      calls.push("first");
    });
    hooks.on("post.saved", () => {
      calls.push("second");
    });
    await hooks.emit("post.saved", { id: "p1" });
    expect(calls).toEqual(["first", "second"]);
  });

  it("passes the payload and only runs handlers of that event", async () => {
    const { hooks } = setup();
    const seen: string[] = [];
    hooks.on("post.saved", (p) => {
      seen.push(`post:${p.id}`);
    });
    hooks.on("page.saved", (p) => {
      seen.push(`page:${p.id}`);
    });
    await hooks.emit("page.saved", { id: "x" });
    expect(seen).toEqual(["page:x"]);
  });

  it("keeps running other handlers when one throws, and logs the failure", async () => {
    const { hooks, lines } = setup();
    const calls: string[] = [];
    hooks.on("post.saved", () => {
      throw new Error("plugin broke");
    });
    hooks.on("post.saved", async () => {
      await Promise.reject(new Error("async broke"));
    });
    hooks.on("post.saved", () => {
      calls.push("ok");
    });
    const result = await hooks.emit("post.saved", { id: "p1" });
    expect(calls).toEqual(["ok"]);
    expect(result.failed).toBe(2);
    expect(lines).toHaveLength(2);
    expect(JSON.parse(lines[0] as string)).toMatchObject({
      level: "error",
      event: "post.saved",
      requestId: "req-1",
      err: { message: "plugin broke" },
    });
  });

  it("does not run a removed handler", async () => {
    const { hooks } = setup();
    let count = 0;
    const off = hooks.on("post.saved", () => {
      count++;
    });
    off();
    await hooks.emit("post.saved", { id: "p1" });
    expect(count).toBe(0);
  });

  it("does not change the current run when a handler registers another", async () => {
    const { hooks } = setup();
    let late = 0;
    hooks.on("post.saved", () => {
      hooks.on("post.saved", () => {
        late++;
      });
    });
    await hooks.emit("post.saved", { id: "p1" });
    expect(late).toBe(0);
  });

  it("rejects unknown event names at compile time", async () => {
    const { hooks } = setup();
    // @ts-expect-error: "post.savd" is not a known event.
    await hooks.emit("post.savd", { id: "p1" });
  });

  it("returns zero failures when no handler is registered", async () => {
    const { hooks } = setup();
    expect(await hooks.emit("post.saved", { id: "p1" })).toEqual({ failed: 0 });
  });
});
