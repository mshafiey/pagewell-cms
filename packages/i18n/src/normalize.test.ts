import { describe, expect, it } from "vitest";
import { localeOfText, normalizeText } from "./normalize.js";

const ZWNJ = "‌";

describe("normalizeText", () => {
  it("replaces Arabic yeh and kaf with Persian letters", () => {
    // "کتابی" typed on an Arabic keyboard: ك + ي
    expect(normalizeText("كتابي", "fa")).toBe("کتابی");
  });

  it("replaces alef maksura with Persian yeh", () => {
    expect(normalizeText("موسى", "fa")).toBe("موسی");
  });

  it("keeps ZWNJ in compound words", () => {
    expect(normalizeText(`می${ZWNJ}خواهم`, "fa")).toBe(`می${ZWNJ}خواهم`);
  });

  it("trims surrounding whitespace", () => {
    expect(normalizeText("  سلام دنیا \n", "fa")).toBe("سلام دنیا");
  });

  it("turns Arabic-Indic digits into Persian digits on fa", () => {
    expect(normalizeText("سال ١٤٠٣", "fa")).toBe("سال ۱۴۰۳");
  });

  it("keeps Latin digits on fa (versions, codes)", () => {
    expect(normalizeText("نسخه 2.5", "fa")).toBe("نسخه 2.5");
  });

  it("turns Persian and Arabic digits into Latin on en", () => {
    expect(normalizeText("Room ۱۲ and ٣٤", "en")).toBe("Room 12 and 34");
  });

  it("lets the caller choose the digit style", () => {
    expect(normalizeText("قیمت ۲۵۰ تومان", "fa", { digits: "latin" })).toBe("قیمت 250 تومان");
  });

  it("composes decomposed text to NFC", () => {
    expect(normalizeText("Ne\u0301e", "en")).toBe("N\u00e9e");
  });
});

describe("localeOfText", () => {
  it("picks the language whose letters fit the text", () => {
    expect(localeOfText("نان تازه")).toBe("fa");
    expect(localeOfText("fresh bread")).toBe("en");
    expect(localeOfText("")).toBe("en");
  });
});
