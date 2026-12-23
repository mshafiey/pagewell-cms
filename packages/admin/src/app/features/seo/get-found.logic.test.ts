import { describe, expect, it } from "vitest";
import { buildTips } from "./get-found.logic";

const clean = {
  aiSearch: true,
  searchConsole: true,
  photosWithoutAlt: 0,
  missingGoogleText: 0,
  longWithoutSummary: 0,
};

describe("buildTips", () => {
  it("has no tips for a clean site or before loading", () => {
    expect(buildTips(clean)).toEqual([]);
    expect(buildTips(undefined)).toEqual([]);
  });
  it("makes one tip per open problem with a link", () => {
    const tips = buildTips({ ...clean, photosWithoutAlt: 1, longWithoutSummary: 3 });
    expect(tips.map((t) => [t.id, t.path])).toEqual([
      ["alt", "/photos"],
      ["summary", "/posts"],
    ]);
    expect(tips[0]?.title).toBe("1 photo has no description");
    expect(tips[1]?.title).toBe("3 long posts have no summary");
  });
});
