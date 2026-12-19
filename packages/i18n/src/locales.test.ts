import { describe, expect, it } from "vitest";
import { dirOf, isLocale, LOCALES, quote } from "./locales.js";

describe("locale registry", () => {
  it("lists en, fa and de", () => {
    expect(Object.keys(LOCALES)).toEqual(["en", "fa", "de"]);
  });

  it("gives Persian its native name and font hint", () => {
    expect(LOCALES.fa.nativeName).toBe("فارسی");
    expect(LOCALES.fa.fontHint).toBe("Vazirmatn");
  });

  it("knows the text direction", () => {
    expect(dirOf("fa")).toBe("rtl");
    expect(dirOf("en")).toBe("ltr");
  });

  it("knows each language's quote marks and its Open Graph name", () => {
    expect(quote("نان", "fa")).toBe("«نان»");
    expect(quote("bread", "en")).toBe("“bread”");
    expect(LOCALES.fa.og).toBe("fa_IR");
    expect(LOCALES.en.og).toBe("en_US");
    expect(LOCALES.fa.latin).toBe(false);
  });

  it("guards unknown codes, including inherited keys", () => {
    expect(isLocale("fa")).toBe(true);
    expect(isLocale("ar")).toBe(false);
    expect(isLocale("toString")).toBe(false);
    expect(isLocale(1)).toBe(false);
  });
});
