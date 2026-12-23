import { afterEach, describe, expect, it } from "vitest";
import { siteLocales } from "../../shared/site-languages";
import { altErrors, altToDraft, draftToAlt } from "./media-alt";

describe("media alt text", () => {
  afterEach(() => siteLocales.set(["en", "fa"]));

  it("requires the description in the site's main language only (22.11)", () => {
    siteLocales.set(["fa", "en"]);
    expect(altErrors({ en: "", fa: "گربه" })).toEqual({});
    expect(altErrors({ en: "A cat", fa: "  " })).toEqual({ fa: "Describe the photo in a few words." });
    siteLocales.set(["en", "fa"]);
    expect(Object.keys(altErrors({ en: "", fa: "گربه" }))).toEqual(["en"]);
    expect(Object.keys(altErrors({ en: "A cat", fa: "گ".repeat(251) }))).toEqual(["fa"]);
  });

  it("sends only the languages that have a text", () => {
    expect(draftToAlt({ en: "", fa: " گربه " })).toEqual([{ locale: "fa", alt: "گربه" }]);
  });

  it("round-trips through the draft", () => {
    const alt = [{ locale: "en" as const, alt: "A cat" }];
    expect(altToDraft(alt)).toEqual({ en: "A cat", fa: "", de: "" });
    expect(draftToAlt({ en: " A cat ", fa: "گربه" })).toEqual([
      { locale: "en", alt: "A cat" },
      { locale: "fa", alt: "گربه" },
    ]);
  });
});
