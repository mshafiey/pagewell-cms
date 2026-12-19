import { describe, expect, it } from "vitest";
import { formatDate, formatNumber } from "./format.js";

// Nowruz 1405 (Jalali) = 21 March 2026.
const NOWRUZ = "2026-03-21T10:00:00Z";

describe("formatDate", () => {
  it("uses the Jalali calendar and Persian digits on fa", () => {
    expect(formatDate(NOWRUZ, "fa")).toBe("۱ فروردین ۱۴۰۵");
  });

  it("uses the Gregorian calendar on en", () => {
    expect(formatDate(NOWRUZ, "en")).toBe("March 21, 2026");
  });

  it("defaults to UTC so the build machine does not matter", () => {
    // 22:00 UTC on 20 March is already 21 March in Tehran.
    expect(formatDate("2026-03-20T22:00:00Z", "fa")).toBe("۲۹ اسفند ۱۴۰۴");
    expect(formatDate("2026-03-20T22:00:00Z", "fa", { timeZone: "Asia/Tehran" })).toBe("۱ فروردین ۱۴۰۵");
  });

  it("can include the time", () => {
    expect(formatDate(NOWRUZ, "fa", { withTime: true, timeZone: "Asia/Tehran" })).toContain("۱۳:۳۰");
  });

  it("puts no Latin comma in a Persian date", () => {
    expect(formatDate(NOWRUZ, "fa")).not.toContain(",");
    expect(formatDate(NOWRUZ, "fa", { withTime: true })).not.toContain(",");
  });

  it("rejects invalid input", () => {
    expect(() => formatDate("not a date", "fa")).toThrow(RangeError);
  });
});

describe("formatNumber", () => {
  it("uses Persian digits and separators on fa", () => {
    expect(formatNumber(1234567.5, "fa")).toBe("۱٬۲۳۴٬۵۶۷٫۵");
  });

  it("uses Latin digits on en", () => {
    expect(formatNumber(1234567.5, "en")).toBe("1,234,567.5");
  });

  it("passes Intl options through", () => {
    expect(formatNumber(0.25, "fa", { style: "percent" })).toBe("۲۵٪");
  });
});
