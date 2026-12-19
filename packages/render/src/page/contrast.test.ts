import { LOOK_BASES } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { contrast, hexToRgb, readableAccents } from "./contrast.js";
import { BASES } from "./palette.js";

const WHITE = hexToRgb("#ffffff");
const ACCENTS = [
  "#c8102e",
  "#6d4aff",
  "#9a5b34",
  "#1f6fdc",
  "#1f8a5b",
  "#ff4f8b",
  "#4f46e5",
  "#c2552d",
  "#4d6b3c",
  "#ffff00",
  "#0ff",
  "#000000",
];

describe("readableAccents", () => {
  for (const base of LOOK_BASES) {
    it.each(ACCENTS)(
      `on the ${base} base, %s gives 4.5:1 text and a fill white text can sit on`,
      (accent) => {
        const { text, fill } = readableAccents(accent, BASES[base]);
        expect(contrast(hexToRgb(text), hexToRgb(BASES[base].bg))).toBeGreaterThanOrEqual(4.5);
        expect(contrast(hexToRgb(fill), WHITE)).toBeGreaterThanOrEqual(5.5);
      },
    );
  }

  it("keeps an accent that is already readable", () => {
    expect(readableAccents("#c8102e", BASES.white).text).toBe("#c8102e");
  });

  it("reads short and alpha hex colours", () => {
    expect(hexToRgb("#0f8")).toEqual([0, 255, 136]);
    expect(hexToRgb("#11223380")).toEqual([17, 34, 51]);
  });
});
