import { describe, expect, it } from "vitest";
import { fitWidth, variantWidthsFor, webpName } from "./resize";

describe("resize helpers", () => {
  it("scales down keeping the ratio and never scales up", () => {
    expect(fitWidth(4000, 3000, 1600)).toEqual({ width: 1600, height: 1200 });
    expect(fitWidth(800, 600, 1600)).toEqual({ width: 800, height: 600 });
  });

  it("only makes variants smaller than the original", () => {
    expect(variantWidthsFor(1600)).toEqual([480, 960]);
    expect(variantWidthsFor(900)).toEqual([480]);
    expect(variantWidthsFor(300)).toEqual([]);
  });

  it("renames to .webp", () => {
    expect(webpName("Holiday Photo.JPG")).toBe("Holiday Photo.webp");
    expect(webpName("noext")).toBe("noext.webp");
  });
});
