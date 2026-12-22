import { describe, expect, it } from "vitest";
import { atTime, localMinute } from "./publish-time";

const NOW = new Date("2026-05-01T10:00:00.000Z");

describe("the publish time", () => {
  it("goes to the server as the same moment the person typed", () => {
    const later = new Date("2026-05-02T08:30:00.000Z");
    expect(atTime(localMinute(later), NOW)).toBe(later.toISOString());
  });

  it("is refused when it is empty or has passed", () => {
    expect(atTime("", NOW)).toBeNull();
    expect(atTime(localMinute(NOW), NOW)).toBeNull();
  });
});
