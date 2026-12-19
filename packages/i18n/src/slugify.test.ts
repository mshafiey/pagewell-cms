import { describe, expect, it } from "vitest";
import { SLUG_MAX_LENGTH, slugify } from "./slugify.js";

// Same pattern as `SlugSchema` in @pagewell/schemas (no dependency on purpose).
const SLUG_PATTERN = /^[\p{Ll}\p{Lo}\p{Nd}]+(?:-[\p{Ll}\p{Lo}\p{Nd}]+)*$/u;
const ZWNJ = "‌";

describe("slugify", () => {
  it("keeps Farsi words and joins them with hyphens", () => {
    expect(slugify("راهنمای خرید لپ تاپ", "fa")).toBe("راهنمای-خرید-لپ-تاپ");
  });

  it("turns ZWNJ into a hyphen", () => {
    expect(slugify(`کتاب${ZWNJ}ها`, "fa")).toBe("کتاب-ها");
  });

  it("normalizes Arabic letters and removes harakat and tatweel", () => {
    expect(slugify("كِتابـــي", "fa")).toBe("کتابی");
  });

  it("keeps آ and أ intact", () => {
    expect(slugify("آموزش آنلاین", "fa")).toBe("آموزش-آنلاین");
    expect(slugify("مسأله", "fa")).toBe("مسأله");
  });

  it("writes digits as Latin", () => {
    expect(slugify("اخبار ۱۴۰۳", "fa")).toBe("اخبار-1403");
  });

  it("drops Persian punctuation", () => {
    expect(slugify("چرا؟ «سؤال» ما، پاسخ شما!", "fa")).toBe("چرا-سؤال-ما-پاسخ-شما");
  });

  it("lowercases and removes Latin accents", () => {
    expect(slugify("  Crème Brûlée: The Recipe! ", "en")).toBe("creme-brulee-the-recipe");
  });

  it("writes German letters the German way", () => {
    expect(slugify("Über uns: Größe & Öffnungszeiten", "de")).toBe("ueber-uns-groesse-oeffnungszeiten");
    expect(slugify("U\u0308ber", "de")).toBe("ueber");
    expect(slugify("Über", "en")).toBe("uber");
  });

  it("returns empty when nothing usable is left", () => {
    expect(slugify("؟!… ", "fa")).toBe("");
  });

  it("caps length without a trailing hyphen", () => {
    const slug = slugify(`${"ب".repeat(SLUG_MAX_LENGTH - 1)} الف`, "fa");
    expect(slug).toHaveLength(SLUG_MAX_LENGTH - 1);
    expect(slug.endsWith("-")).toBe(false);
  });

  it("caps by UTF-16 units without splitting a surrogate pair", () => {
    // U+20000 is a CJK letter (\p{Lo}) stored as two units; 51 of them = 102 units.
    const slug = slugify("\u{20000}".repeat(51), "fa");
    expect(slug).toHaveLength(SLUG_MAX_LENGTH);
    expect(slug).toMatch(SLUG_PATTERN);
  });

  it.each(["سلام دنیا", `نیم${ZWNJ}فاصله و ۱۲۳`, "Mixed متن 42 — test", "ـــ تست ـــ"])(
    "produces a valid slug for %s",
    (text) => {
      expect(slugify(text, "fa")).toMatch(SLUG_PATTERN);
    },
  );
});
