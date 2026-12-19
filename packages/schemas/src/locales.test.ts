import { LOCALES } from "@pagewell/i18n";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { LocaleSchema, perLocale, translations } from "./common.js";

describe("LocaleSchema", () => {
  it("lists the same locales as the i18n registry, in the same order", () => {
    expect(LocaleSchema.options).toEqual(Object.keys(LOCALES));
  });
});

describe("perLocale and translations", () => {
  const [rtl, ltr] = (["rtl", "ltr"] as const).map(
    (dir) => LocaleSchema.options.find((code) => LOCALES[code].dir === dir) ?? "",
  );
  const item = z.object({ locale: LocaleSchema, title: z.string() });

  it("accepts one entry for an RTL and one for an LTR locale", () => {
    const list = [
      { locale: rtl, title: "سلام" },
      { locale: ltr, title: "Hello" },
    ];
    expect(perLocale(item).safeParse(list).success).toBe(true);
  });

  it("refuses the same locale twice", () => {
    const list = [
      { locale: ltr, title: "a" },
      { locale: ltr, title: "b" },
    ];
    expect(perLocale(item).safeParse(list).success).toBe(false);
  });

  it("lets a per-locale list be empty but translations need one entry", () => {
    expect(perLocale(item).safeParse([]).success).toBe(true);
    expect(translations(item).safeParse([]).success).toBe(false);
  });
});
