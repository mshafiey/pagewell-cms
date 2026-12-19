import { describe, expect, it } from "vitest";
import { seoLevel, seoScore } from "./seo.rules.js";

const clean = {
  published: 3,
  aiSearch: true,
  ownershipVerified: true,
  photosWithoutAlt: 0,
  missingDescription: 0,
  longWithoutSummary: 0,
};

describe("seoScore", () => {
  it("is 0 when nothing is published", () => expect(seoScore({ ...clean, published: 0 })).toBe(0));
  it("is 100 when everything is done", () => expect(seoScore(clean)).toBe(100));
  it("loses points per open tip, AI search off, and no ownership code", () => {
    expect(seoScore({ ...clean, photosWithoutAlt: 2 })).toBe(92);
    expect(seoScore({ ...clean, aiSearch: false })).toBe(84);
    expect(seoScore({ ...clean, ownershipVerified: false })).toBe(90);
    expect(
      seoScore({
        published: 3,
        aiSearch: false,
        ownershipVerified: false,
        photosWithoutAlt: 1,
        missingDescription: 1,
        longWithoutSummary: 1,
      }),
    ).toBe(50);
  });
  it("names the level", () => {
    expect([seoLevel(100), seoLevel(75), seoLevel(50)]).toEqual(["great", "good", "getting_there"]);
  });
});
