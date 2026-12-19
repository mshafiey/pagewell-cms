import { describe, expect, it } from "vitest";
import { clockMs, fixedClock, systemClock } from "./clock.js";

describe("systemClock", () => {
  it("gives the current time as an ISO 8601 UTC string", () => {
    const before = Date.now();
    const now = systemClock.now();
    expect(now).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/);
    expect(Date.parse(now)).toBeGreaterThanOrEqual(before);
  });
});

describe("fixedClock", () => {
  it("stays still until the test moves it", () => {
    const clock = fixedClock("2026-03-01T10:00:00.000Z");
    expect(clock.now()).toBe("2026-03-01T10:00:00.000Z");
    expect(clock.now()).toBe("2026-03-01T10:00:00.000Z");
  });

  it("moves forward by milliseconds and jumps to a set time", () => {
    const clock = fixedClock("2026-03-01T10:00:00.000Z");
    clock.advance(90_000);
    expect(clock.now()).toBe("2026-03-01T10:01:30.000Z");
    clock.set("2027-01-01T00:00:00.000Z");
    expect(clockMs(clock)).toBe(Date.UTC(2027, 0, 1));
  });

  it("rejects a start that is not a time", () => {
    expect(() => fixedClock("tomorrow")).toThrow(RangeError);
  });
});
