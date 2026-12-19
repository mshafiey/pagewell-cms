import { COLOUR_SETS, LOOK_MODES, type Look } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { contrast, hexToRgb, readableAccents } from "./contrast.js";
import { inkOn, pageColours, SETS } from "./palette.js";

const ratio = (a: string, b: string) => contrast(hexToRgb(a), hexToRgb(b));
const look = (over: Partial<Look>): Look => ({
  accent: "#2563eb",
  base: "white",
  font: "modern",
  size: "md",
  corners: "soft",
  ...over,
});

describe("colour sets", () => {
  it("every set, light and dark, has readable text, links and buttons (contrast 4.5)", () => {
    for (const set of COLOUR_SETS) {
      for (const mode of LOOK_MODES) {
        const page = pageColours(look({ set, mode }));
        const { accent } = SETS[set][mode];
        const { text, fill } = readableAccents(accent, page);
        expect(ratio(page.ink, page.bg), `${set} ${mode} text`).toBeGreaterThanOrEqual(4.5);
        expect(ratio(text, page.bg), `${set} ${mode} link`).toBeGreaterThanOrEqual(4.5);
        expect(ratio("#ffffff", fill), `${set} ${mode} button`).toBeGreaterThanOrEqual(4.5);
      }
    }
  });

  it("own accents, light, dark or in between, stay readable on every set as links and under white text", () => {
    for (const set of COLOUR_SETS) {
      for (const mode of LOOK_MODES) {
        const page = pageColours(look({ set, mode }));
        for (const accent of ["#fff3cc", "#ffff00", "#777777", "#14181f", "#1f5f8b"]) {
          const { text, fill } = readableAccents(accent, page);
          expect(ratio(text, page.bg), `${set} ${mode} ${accent}`).toBeGreaterThanOrEqual(4.5);
          expect(ratio("#ffffff", fill), `${set} ${mode} ${accent} fill`).toBeGreaterThanOrEqual(4.5);
        }
      }
    }
  });

  it("an own page colour gets the text colour that reads on it", () => {
    for (const bg of ["#ffffff", "#000000", "#777777", "#f2b705", "#1f5f8b", "#ff00ff"]) {
      expect(ratio(inkOn(bg), bg), bg).toBeGreaterThanOrEqual(4.5);
    }
    expect(pageColours(look({ bg: "#101216", set: "sun" })).bg).toBe("#101216");
  });

  it("a look without a set keeps its older base", () => {
    expect(pageColours(look({ base: "cream" })).bg).toBe("#fbf6ee");
    expect(pageColours(look({ base: "cream", set: "sea", mode: "dark" })).bg).toBe("#0d2130");
  });
});
