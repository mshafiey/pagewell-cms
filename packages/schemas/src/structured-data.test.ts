import { describe, expect, it } from "vitest";
import { STRUCTURED_DATA_MAX_CHARS, StructuredDataSchema } from "./structured-data.js";

const ok = (v: unknown) => StructuredDataSchema.safeParse(v).success;

describe("structured data from plugins", () => {
  it("accepts a typed node with text, numbers, lists and nested nodes", () => {
    expect(
      ok({
        "@type": "VisualArtwork",
        name: "Blue sea",
        width: { "@type": "Distance", name: "40 cm" },
        artMedium: ["Oil", "Canvas"],
        dateCreated: "2026",
        image: ["https://example.com/media/a.webp"],
        creator: { "@type": "Person", name: "A painter", sameAs: "https://example.com/artist/" },
        inLanguage: "fa",
        abstract: "دریای آبی\nدر سپیده‌دم",
      }),
    ).toBe(true);
  });

  it("needs a schema.org @type and refuses JSON-LD keywords such as @context and @id", () => {
    expect(ok({ name: "No type" })).toBe(false);
    expect(ok({ "@type": "newsArticle" })).toBe(false);
    expect(ok({ "@type": "NewsArticle", "@context": "https://evil.example" })).toBe(false);
    expect(ok({ "@type": "NewsArticle", "@id": "x" })).toBe(false);
  });

  it("takes a list of up to three types, each a schema.org type name", () => {
    expect(ok({ "@type": ["VisualArtwork", "Product"], name: "Blue sea" })).toBe(true);
    expect(ok({ "@type": [] })).toBe(false);
    expect(ok({ "@type": ["VisualArtwork", "product"] })).toBe(false);
    expect(ok({ "@type": ["VisualArtwork", 1] })).toBe(false);
    expect(ok({ "@type": ["Thing", "Product", "Book", "Movie"] })).toBe(false);
  });

  it("allows only http(s) addresses in address properties", () => {
    expect(ok({ "@type": "Thing", url: "javascript:alert(1)" })).toBe(false);
    expect(ok({ "@type": "Thing", image: ["https://ok.example/a.png", "data:image/png;base64,AA"] })).toBe(
      false,
    );
    expect(ok({ "@type": "Thing", sameAs: "https://user:pw@ok.example/" })).toBe(false);
  });

  it("refuses control characters, nodes deeper than three levels and data over the size limit", () => {
    expect(ok({ "@type": "Thing", name: "a\u0000b" })).toBe(false);
    const deep = {
      "@type": "Thing",
      a: { "@type": "Thing", b: { "@type": "Thing", c: { "@type": "Thing" } } },
    };
    expect(ok(deep)).toBe(false);
    const big = Array.from({ length: 10 }, () => "x".repeat(1000));
    expect(ok({ "@type": "Thing", keywords: big })).toBe(false);
    expect(JSON.stringify({ "@type": "Thing", keywords: big }).length).toBeGreaterThan(
      STRUCTURED_DATA_MAX_CHARS,
    );
  });
});
