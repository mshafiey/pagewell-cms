import { CreateTagInputSchema, type TermTranslation } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { ApiError } from "../core/api";
import { isChanged, missingIn, refusedIn, termForm, termInput } from "./term-form";

const german: TermTranslation = { locale: "de", name: "Reisen", slug: "reisen" };

describe("the form of a category or tag", () => {
  it("makes the address from the name in each language, unless the person gave one", () => {
    const sent = termInput({ "en.name": "City Trips", "fa.name": "سفر شهری", "fa.slug": "سفر" }, [
      "en",
      "fa",
    ]);
    expect(sent).toEqual([
      { locale: "en", name: "City Trips", slug: "city-trips" },
      { locale: "fa", name: "سفر شهری", slug: "سفر" },
    ]);
    expect(CreateTagInputSchema.safeParse({ translations: sent }).success).toBe(true);
  });

  it("leaves out a language without a name and keeps one the site does not use now", () => {
    expect(termInput({ "en.name": "Trips" }, ["en", "fa"], [german])).toEqual([
      { locale: "en", name: "Trips", slug: "trips" },
      german,
    ]);
  });

  it("shows what is stored and knows what changed", () => {
    const form = termForm([german]);
    expect(form).toEqual({ "de.name": "Reisen", "de.slug": "reisen" });
    expect(isChanged(form, { ...form, "de.description": "" })).toBe(false);
    expect(isChanged(form, { ...form, "de.name": "Reise" })).toBe(true);
  });

  it("asks for a name in the main language, and in one that has other words", () => {
    expect(missingIn({}, ["en", "fa"])).toEqual({ "en.name": "Give it a name." });
    expect(missingIn({ "en.name": "Trips", "fa.slug": "سفر" }, ["en", "fa"])).toEqual({
      "fa.name": "Give it a name.",
    });
  });

  it("asks for letters or numbers when the name alone gives no address", () => {
    const problem = { "en.name": "Use letters or numbers in the name." };
    expect(missingIn({ "en.name": "!!!" }, ["en"])).toEqual(problem);
    expect(missingIn({ "en.name": "!!!", "en.slug": "wow" }, ["en"])).toEqual({});
  });

  it("puts a refusal at the field it is about", () => {
    const refused = new ApiError(400, "validation", "Invalid input", {
      "translations.0.slug": ["Invalid slug"],
    });
    expect(refusedIn(refused, [german])).toEqual({ "de.slug": "Invalid slug" });
  });
});
