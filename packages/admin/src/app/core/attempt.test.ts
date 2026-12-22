import { describe, expect, it } from "vitest";
import { ApiError } from "./api";
import { Attempt } from "./attempt";

describe("one call of a button", () => {
  it("is busy only while it runs and says that it worked", async () => {
    const attempt = new Attempt();
    const running = attempt.run(async () => {}, "Could not save.");
    expect(attempt.busy()).toBe(true);
    expect(await running).toBe(true);
    expect([attempt.busy(), attempt.error()]).toEqual([false, ""]);
  });

  it("keeps the server's words, or the screen's own when there are none", async () => {
    const attempt = new Attempt();
    const refuse = (err: Error) => attempt.run(() => Promise.reject(err), "Could not save.");
    expect(await refuse(new ApiError(409, "conflict", "This username is taken"))).toBe(false);
    expect(attempt.error()).toBe("This username is taken");
    await refuse(new TypeError("Failed to fetch"));
    expect(attempt.error()).toBe("Could not save.");
  });

  it("lets the screen move the message to its field", async () => {
    const attempt = new Attempt();
    const refusal = new ApiError(400, "validation", "Invalid input");
    await attempt.run(
      () => Promise.reject(refusal),
      "Could not save.",
      () => attempt.error.set(""),
    );
    expect(attempt.error()).toBe("");
  });
});
