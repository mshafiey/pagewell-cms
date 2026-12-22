import { LocaleSchema } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { ALL_LOCALES, withLanguage, withMain } from "./languages";

describe("the languages of a site", () => {
  it("offer every language the server accepts", () => {
    expect(ALL_LOCALES).toEqual(LocaleSchema.options);
  });

  it("add a language at the end, so the main one stays", () => {
    expect(withLanguage(["fa"], "en", true)).toEqual(["fa", "en"]);
  });

  it("make the next language the main one when the main one goes", () => {
    expect(withLanguage(["fa", "en"], "fa", false)).toEqual(["en"]);
  });

  it("keep the last language", () => {
    expect(withLanguage(["fa"], "fa", false)).toEqual(["fa"]);
  });

  it("move the new main language to the front", () => {
    expect(withMain(["en", "de", "fa"], "fa")).toEqual(["fa", "en", "de"]);
  });
});
