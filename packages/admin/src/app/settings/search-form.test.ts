import { describe, expect, it } from "vitest";
import { withLocales } from "../core/site-locales";
import { aiForm, aiInput, codeOf, codesForm, codesInput, onTopOf } from "./search-form";

describe("the search engines and AI form", () => {
  it("shows what counts while nobody chose: AI answers on, AI training off", () => {
    const settings = {
      siteName: [{ locale: "en" as const, name: "Example" }],
      locales: ["en" as const],
      defaultLocale: "en" as const,
      featureFlags: {},
      plugins: {},
    };
    const site = withLocales({ version: "default", settings });
    expect(aiForm(site)).toEqual({ search: true, training: false });
    expect(codesForm(site)).toEqual({ google: "", bing: "" });
  });

  it("takes the code out of a pasted meta tag", () => {
    expect(codeOf('<meta name="google-site-verification" content="abc_DEF-123" />')).toBe("abc_DEF-123");
    expect(codeOf("<meta name='msvalidate.01' content='0123ABCD'>")).toBe("0123ABCD");
    expect(codeOf("  abc_DEF-123 ")).toBe("abc_DEF-123");
  });

  it("sends no empty code, so an emptied one is removed", () => {
    expect(codesInput({ bing: "0123ABCD", google: " " })).toEqual({ verification: { bing: "0123ABCD" } });
    expect(aiInput({ search: true, training: false })).toEqual({
      aiAccess: { search: true, training: false },
    });
  });

  it("keeps what somebody else saved meanwhile", () => {
    const before = { google: "", bing: "" };
    const now = { google: "", bing: "0123ABCD" };
    expect(onTopOf(now, before, { ...before, google: "abcdefgh" })).toEqual({ ...now, google: "abcdefgh" });
  });
});
