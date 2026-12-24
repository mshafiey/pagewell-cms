import { describe, expect, it } from "vitest";
import { HIDE_DAYS, temporaryParts } from "./temporary.logic";

const DAY = 24 * 60 * 60 * 1000;
const NOW = Date.UTC(2026, 10, 27);

describe("temporaryParts", () => {
  it("shows only the true parts: both, address only, email only, none", () => {
    expect(temporaryParts({ address: true, email: true }, null, NOW)).toEqual(["address", "email"]);
    expect(temporaryParts({ address: true, email: false }, null, NOW)).toEqual(["address"]);
    expect(temporaryParts({ address: false, email: true }, null, NOW)).toEqual(["email"]);
    expect(temporaryParts({ address: false, email: false }, null, NOW)).toEqual([]);
    expect(temporaryParts(null, null, NOW)).toEqual([]);
  });

  it("Hide for now lasts 30 days, then the card is back", () => {
    const both = { address: true, email: true };
    expect(HIDE_DAYS).toBe(30);
    expect(temporaryParts(both, NOW, NOW)).toEqual([]);
    expect(temporaryParts(both, NOW - 29 * DAY, NOW)).toEqual([]);
    expect(temporaryParts(both, NOW - 30 * DAY, NOW)).toHaveLength(2);
    // Hidden, and nothing is temporary any more: still no card.
    expect(temporaryParts({ address: false, email: false }, NOW - 40 * DAY, NOW)).toEqual([]);
  });
});
