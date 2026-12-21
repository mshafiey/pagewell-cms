import { describe, expect, it } from "vitest";
import {
  McpPreviewThemeInputSchema,
  THEME_FILE_SIZE_MAX,
  THEME_SIZE_MAX,
  ThemeFileChangesSchema,
  ThemeSchema,
  ThemeWordsSchema,
} from "./theme.js";

const theme = (files: Record<string, string>) => ThemeSchema.safeParse({ name: "Bold tiles", files });

describe("ThemeSchema", () => {
  it("accepts templates and one theme.css", () => {
    expect(theme({ "page.html": "<main>{{title}}</main>", "theme.css": "main{}" }).success).toBe(true);
  });

  it("accepts words.json as the only JSON file", () => {
    expect(theme({ "words.json": "{}" }).success).toBe(true);
    expect(theme({ "texts.json": "{}" }).success).toBe(false);
  });

  it.each(["../layout.html", "Page.html", "page.js", "extra.css"])("refuses the file name %j", (name) => {
    expect(theme({ [name]: "x" }).success).toBe(false);
  });

  it("caps the size of one file and of all files together", () => {
    expect(theme({ "page.html": "x".repeat(THEME_FILE_SIZE_MAX + 1) }).success).toBe(false);
    const many = Object.fromEntries(
      Array.from({ length: 4 }, (_, i) => [`part-${i}.html`, "x".repeat(THEME_SIZE_MAX / 4 + 1)]),
    );
    expect(theme(many).success).toBe(false);
  });
});

describe("theme changes and preview", () => {
  it("a fix sends at least one file; null takes a file out", () => {
    expect(ThemeFileChangesSchema.safeParse({}).success).toBe(false);
    expect(ThemeFileChangesSchema.safeParse({ "section-hero.html": null }).success).toBe(true);
  });

  it("previews a language home or one address below it", () => {
    for (const path of ["/en/", "/fa/درباره/"])
      expect(McpPreviewThemeInputSchema.safeParse({ path }).success, path).toBe(true);
    for (const path of ["/en", "/en/a/b/", "//evil.example/", "/en/?x=1"])
      expect(McpPreviewThemeInputSchema.safeParse({ path }).success, path).toBe(false);
  });
});

describe("ThemeWordsSchema", () => {
  it("accepts a word with a text in one language or more", () => {
    expect(ThemeWordsSchema.safeParse({ readMore: { en: "Read more" } }).success).toBe(true);
  });

  it.each(["url", "Href", "SRC", "srcset", "linkHtml", "Read-more"])("refuses the key %j", (key) => {
    expect(ThemeWordsSchema.safeParse({ [key]: { en: "x" } }).success).toBe(false);
  });

  it("refuses no words, a word without text, an empty text and a text over 200 characters", () => {
    for (const words of [{}, { a: {} }, { a: { en: " " } }, { a: { en: "x".repeat(201) } }])
      expect(ThemeWordsSchema.safeParse(words).success, JSON.stringify(words).slice(0, 40)).toBe(false);
  });
});
