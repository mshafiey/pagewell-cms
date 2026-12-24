import { SettingsRouteInputSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { ApiError } from "../core/api";
import { withLocales as snapshot } from "../core/site-locales";
import {
  isChanged,
  missingNames,
  namesForm,
  namesInput,
  onTopOf,
  type SiteForm,
  siteProblems,
  textsForm,
  textsInput,
  withLocales,
} from "./site-form";

const saved = snapshot({
  version: "2026-01-01T00:00:00.000Z",
  settings: {
    siteName: [
      { locale: "en", name: "Example Works" },
      { locale: "fa", name: "نمونه" },
    ],
    siteTexts: [{ locale: "fa", slogan: "کار خوب" }],
    locales: ["en", "fa"],
    defaultLocale: "fa",
    featureFlags: {},
    plugins: {},
  },
});
const [names, words] = [namesForm(saved), textsForm(saved)];
const form: SiteForm = { locales: names.locales, texts: { ...names.texts, ...words.texts } };
const typed = (texts: Record<string, string>): SiteForm => ({ ...form, texts: { ...form.texts, ...texts } });

describe("the name and languages form", () => {
  it("shows the main language first and the texts of every language", () => {
    expect([names.locales, words.locales]).toEqual([
      ["fa", "en"],
      ["fa", "en"],
    ]);
    expect(names.texts).toEqual({ "en.name": "Example Works", "fa.name": "نمونه" });
    expect(words.texts).toEqual({ "fa.slogan": "کار خوب" });
  });

  it("sends settings the server accepts, without the empty texts", () => {
    const next = typed({ "en.phone": "  +49 30 1234 ", "fa.slogan": "" });
    const input = { ...namesInput(next), ...textsInput(next) };
    expect(input).toEqual({
      siteName: [
        { locale: "en", name: "Example Works" },
        { locale: "fa", name: "نمونه" },
      ],
      siteTexts: [{ locale: "en", phone: "+49 30 1234" }],
      locales: ["fa", "en"],
      defaultLocale: "fa",
    });
    expect(SettingsRouteInputSchema.safeParse(input).success).toBe(true);
  });

  it("gives a new language the name of the main one and keeps the words of one turned off", () => {
    const next = withLocales(form, ["fa", "de"]);
    expect(next.texts["de.name"]).toBe("نمونه");
    expect(namesInput(next).siteName).toContainEqual({ locale: "en", name: "Example Works" });
  });

  it("knows whether something changed", () => {
    expect(isChanged(form, typed({}))).toBe(false);
    expect(isChanged(form, typed({ "en.slogan": "" }))).toBe(false);
    expect(isChanged(form, typed({ "en.slogan": "Good work" }))).toBe(true);
    expect(isChanged(form, { ...form, locales: ["en", "fa"] })).toBe(true);
  });

  it("keeps what somebody else saved meanwhile in other places", () => {
    const now: SiteForm = { locales: ["fa"], texts: { ...form.texts, "fa.phone": "123" } };
    const merged = onTopOf(now, form, typed({ "fa.slogan": "تازه" }));
    expect(merged.locales).toEqual(["fa"]);
    expect(merged.texts).toMatchObject({ "fa.phone": "123", "fa.slogan": "تازه" });
  });

  it("finds the languages without a name, only among those the site has", () => {
    expect(missingNames(typed({ "en.name": " " }))).toEqual(["en.name"]);
    expect(missingNames({ ...typed({ "en.name": "" }), locales: ["fa"] })).toEqual([]);
  });

  it("puts a refusal under the text it is about", () => {
    const refused = new ApiError(400, "validation", "Invalid input", { "siteTexts.0.phone": ["Too long"] });
    expect(siteProblems(refused, textsInput(typed({ "en.phone": "1" })))).toEqual({ "en.phone": "Too long" });
    expect(siteProblems(new TypeError("offline"), {})).toEqual({});
  });
});
