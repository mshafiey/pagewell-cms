import { describe, expect, it } from "vitest";
import { BUSINESS_DOCUMENT_MAX, BusinessProfileSchema } from "./business.js";

const parse = (input: unknown) => BusinessProfileSchema.safeParse(input);

describe("BusinessProfileSchema", () => {
  it("accepts an empty object as an empty profile", () => {
    expect(parse({})).toEqual({ success: true, data: { texts: [], documents: [] } });
  });

  it("accepts a part of the profile (an AI draft may hold only some fields)", () => {
    const result = parse({ texts: [{ locale: "en", about: "  A small studio.  " }] });
    expect(result.success && result.data.texts[0]?.about).toBe("A small studio.");
  });

  it("keeps Persian text with ZWNJ", () => {
    const about = "استودیویی کوچک کنار دریا که می‌سازد";
    const result = parse({ texts: [{ locale: "fa", about, tone: ["گرم", "کوتاه"] }] });
    expect(result.success && result.data.texts[0]?.about).toBe(about);
  });

  it("refuses two texts for the same locale", () => {
    expect(parse({ texts: [{ locale: "en" }, { locale: "en" }] }).success).toBe(false);
  });

  it("refuses unknown fields, so a draft cannot carry extra data", () => {
    expect(parse({ texts: [{ locale: "en", publish: true }] }).success).toBe(false);
    expect(parse({ settings: {} }).success).toBe(false);
  });

  it("refuses invisible control characters", () => {
    expect(parse({ texts: [{ locale: "en", about: "hi‮there" }] }).success).toBe(false);
  });

  it("caps list lengths and text sizes", () => {
    expect(parse({ texts: [{ locale: "en", tone: Array(9).fill("warm") }] }).success).toBe(false);
    expect(parse({ texts: [{ locale: "en", about: "a".repeat(2001) }] }).success).toBe(false);
  });

  it("allows at most 20 documents of 8000 characters each", () => {
    const doc = (i: number) => ({ title: `Doc ${i}`, text: "x".repeat(8000) });
    const docs = Array.from({ length: BUSINESS_DOCUMENT_MAX }, (_, i) => doc(i));
    expect(parse({ documents: docs }).success).toBe(true);
    expect(parse({ documents: [...docs, doc(99)] }).success).toBe(false);
    expect(parse({ documents: [{ title: "Big", text: "x".repeat(8001) }] }).success).toBe(false);
  });

  it("refuses an empty document text and repeated titles", () => {
    expect(parse({ documents: [{ title: "A", text: "   " }] }).success).toBe(false);
    const twice = [
      { title: "A", text: "one" },
      { title: "A", text: "two" },
    ];
    expect(parse({ documents: twice }).success).toBe(false);
  });

  it("keeps line breaks in hours", () => {
    const place = { name: "Studio", hours: "Mon–Fri 7–18\nSat 8–18" };
    const result = parse({ texts: [{ locale: "en", places: [place] }] });
    expect(result.success && result.data.texts[0]?.places?.[0]?.hours).toBe("Mon–Fri 7–18\nSat 8–18");
  });
});
