import { describe, expect, it } from "vitest";
import { ColorSchema, OpeningHoursSchema, TimeZoneSchema } from "./brand.js";

describe("brand", () => {
  it("takes hex colours only, so nothing can close a CSS rule", () => {
    for (const ok of ["#fff", "#1F5F8B", "#1f5f8b80"])
      expect(ColorSchema.safeParse(ok).success, ok).toBe(true);
    for (const bad of ["red", "#ffff", "#fff;}", "url(x)"])
      expect(ColorSchema.safeParse(bad).success, bad).toBe(false);
  });

  it("opening hours name each day once, with real times", () => {
    const monday = { day: 1, open: "08:00", close: "18:30" };
    expect(OpeningHoursSchema.safeParse([monday, { ...monday, day: 6 }]).success).toBe(true);
    expect(OpeningHoursSchema.safeParse([monday, monday]).success).toBe(false);
    expect(OpeningHoursSchema.safeParse([{ ...monday, close: "24:00" }]).success).toBe(false);
    expect(OpeningHoursSchema.safeParse([{ ...monday, day: 8 }]).success).toBe(false);
  });

  it("knows IANA time zones", () => {
    expect(TimeZoneSchema.safeParse("Asia/Tehran").success).toBe(true);
    expect(TimeZoneSchema.safeParse("Mars/Olympus").success).toBe(false);
  });
});
