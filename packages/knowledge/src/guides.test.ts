import { PresetIdSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import type { Guide } from "./guide.js";
import { buildGuides, CORE_GUIDES } from "./guides.js";
import { INTRO_ID } from "./intro.js";
import { PACKS } from "./packs.js";

const pluginGuide: Guide = {
  id: "pack-shop",
  title: "Shop",
  when: "The site is a shop.",
  text: "- Prices first.",
};

describe("buildGuides", () => {
  it("holds the intro and every core guide by id", () => {
    const guides = buildGuides();
    expect(Object.keys(guides)).toEqual([INTRO_ID, ...CORE_GUIDES.map((g) => g.id)]);
  });

  it("lists every guide in the intro, with when to read it, and not the intro itself", () => {
    const intro = buildGuides()[INTRO_ID]?.text ?? "";
    for (const guide of CORE_GUIDES) expect(intro).toContain(`- "${guide.id}": ${guide.when}`);
    expect(intro).not.toContain(`- "${INTRO_ID}"`);
  });

  it("adds a plugin guide to the list and to the intro", () => {
    const guides = buildGuides([pluginGuide]);
    expect(guides["pack-shop"]).toBe(pluginGuide);
    expect(guides[INTRO_ID]?.text).toContain('- "pack-shop": The site is a shop.');
  });

  it("refuses a guide that would replace a core guide or the intro", () => {
    expect(() => buildGuides([{ ...pluginGuide, id: "write-post" }])).toThrow("used twice");
    expect(() => buildGuides([{ ...pluginGuide, id: INTRO_ID }])).toThrow("used twice");
  });

  it("refuses an id the get_guide input could not ask for", () => {
    expect(() => buildGuides([{ ...pluginGuide, id: "Pack_Shop" }])).toThrow("lowercase");
    expect(() => buildGuides([{ ...pluginGuide, id: "constructor" }])).not.toThrow();
  });
});

describe("packs", () => {
  it("has one pack per core site preset", () => {
    expect(Object.keys(PACKS).sort()).toEqual([...PresetIdSchema.options].sort());
  });
});
