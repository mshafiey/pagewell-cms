import { describe, expect, it } from "vitest";
import { DEFAULT_SETTINGS } from "../modules/settings/settings.defaults.js";
import { siteTextsOf } from "./site-texts.js";

const names = [
  { locale: "en" as const, name: "Harbor" },
  { locale: "fa" as const, name: "بندر" },
];

describe("siteTextsOf", () => {
  it("is missing until the owner saves site texts, so nothing changes by itself", () => {
    expect(siteTextsOf(DEFAULT_SETTINGS, "en")).toBeUndefined();
    // Saved with nothing typed, or emptied again: the same as never saved.
    expect(siteTextsOf({ ...DEFAULT_SETTINGS, siteTexts: [] }, "en")).toBeUndefined();
    const blank = [{ locale: "en" as const, slogan: "" }];
    expect(siteTextsOf({ ...DEFAULT_SETTINGS, siteTexts: blank }, "en")).toBeUndefined();
  });

  it("gives the language's texts; a missing one comes from the main language", () => {
    const settings = {
      ...DEFAULT_SETTINGS,
      siteName: names,
      siteTexts: [
        { locale: "en" as const, slogan: "Good coffee", phone: "040 1" },
        { locale: "fa" as const, slogan: "قهوه خوب", phone: "" },
      ],
    };
    expect(siteTextsOf(settings, "fa")).toEqual({
      name: "بندر",
      slogan: "قهوه خوب",
      address: undefined,
      phone: "040 1",
    });
  });
});
