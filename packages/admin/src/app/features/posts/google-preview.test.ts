import { describe, expect, it } from "vitest";
import { previewOf } from "./google-preview";

const base = {
  locale: "en" as const,
  title: "Hello",
  slug: "hello",
  summary: "Short",
  seoTitle: "",
  seoDescription: "",
};

describe("previewOf", () => {
  it("uses title, summary and the site path", () => {
    expect(previewOf(base, "https://example.com")).toEqual({
      title: "Hello",
      path: "example.com › en › hello",
      text: "Short",
    });
  });

  it("prefers SEO fields and cuts long text", () => {
    const p = previewOf({ ...base, seoTitle: "x".repeat(80), seoDescription: "Search text" }, null);
    expect(p.title).toHaveLength(60);
    expect(p.title.endsWith("…")).toBe(true);
    expect(p.text).toBe("Search text");
    expect(p.path).toBe("your-site › en › hello");
  });
});
