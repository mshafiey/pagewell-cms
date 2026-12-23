import { describe, expect, it } from "vitest";
import { withLocales } from "../core/site-locales";
import { codeOf, onTopOf, type SearchForm, searchForm, searchInput } from "./search-form";

const form: SearchForm = { google: "", bing: "", search: true, training: false };

describe("the search engines and AI form", () => {
  it("shows what counts while nobody chose: AI answers on, AI training off", () => {
    const settings = {
      siteName: [{ locale: "en" as const, name: "Example" }],
      locales: ["en" as const],
      defaultLocale: "en" as const,
      featureFlags: {},
      plugins: {},
    };
    expect(searchForm(withLocales({ version: "default", settings }))).toEqual(form);
  });

  it("takes the code out of a pasted meta tag", () => {
    expect(codeOf('<meta name="google-site-verification" content="abc_DEF-123" />')).toBe("abc_DEF-123");
    expect(codeOf("<meta name='msvalidate.01' content='0123ABCD'>")).toBe("0123ABCD");
    expect(codeOf("  abc_DEF-123 ")).toBe("abc_DEF-123");
  });

  it("sends no empty code, so an emptied one is removed", () => {
    expect(searchInput({ ...form, bing: "0123ABCD", google: " " })).toEqual({
      verification: { bing: "0123ABCD" },
      aiAccess: { search: true, training: false },
    });
  });

  it("keeps what somebody else saved meanwhile", () => {
    const now = { ...form, bing: "0123ABCD" };
    expect(onTopOf(now, form, { ...form, search: false })).toEqual({ ...now, search: false });
  });
});
