import { describe, expect, it } from "vitest";
import { checkTheme } from "../theme-checks.js";
import { ctx } from "./fixtures.test-utils.js";
import { renderPage } from "./render.js";
import { SETTINGS } from "./site.test-utils.js";
import { readThemeWords, themeWordsIn } from "./theme-words.js";

const brand = SETTINGS.brand ?? {
  look: { accent: "#000000", base: "white", font: "modern", size: "md", corners: "soft" },
};
const WORDS = { readMore: { en: "Read more", fa: "بیشتر بخوانید" }, search: { en: "Find" } };
const theme = (layout: string, words: unknown) => ({
  files: { "layout.html": layout, "words.json": JSON.stringify(words) },
  updatedAt: `${layout}${JSON.stringify(words)}`,
});
const draw = (layout: string, words: unknown, locale: "en" | "fa", data: Record<string, unknown> = {}) =>
  renderPage(
    theme(layout, words),
    { ctx: ctx(locale), brand },
    { title: "T", path: `/${locale}/` },
    "home",
    data,
  );

describe("theme words", () => {
  it("shows a theme word in the page's language, RTL and LTR", () => {
    expect(draw("<p>{{words.readMore}}</p>", WORDS, "en")).toContain("<p>Read more</p>");
    expect(draw("<p>{{words.readMore}}</p>", WORDS, "fa")).toContain("<p>بیشتر بخوانید</p>");
  });

  it("lets a theme word win over Pagewell's word of the same key", () => {
    const data = { words: { search: "Search", home: "Home" } };
    expect(draw("<p>{{words.search}}|{{words.home}}</p>", WORDS, "en", data)).toContain("<p>Find|Home</p>");
  });

  it("falls back to Pagewell's word, never to another language, when the theme lacks the page's language", () => {
    const data = { words: { search: "جستجو" } };
    expect(draw("<p>{{words.search}}</p>", WORDS, "fa", data)).toContain("<p>جستجو</p>");
    expect(themeWordsIn(WORDS, "de")).toEqual({});
  });

  it("prints a theme word escaped on the live page", () => {
    const words = { note: { en: '<img src=x onerror="alert(1)">' } };
    const out = draw("<p>{{words.note}}</p>", words, "en");
    expect(out).toContain("<p>&lt;img src=x onerror=&quot;alert(1)&quot;&gt;</p>");
    expect(out).not.toContain("<img");
  });

  it("adds no words from a file that is not valid", () => {
    expect(draw("<p>[{{words.readMore}}]</p>", "not an object", "en")).toContain("<p>[]</p>");
  });
});

describe("readThemeWords", () => {
  it("reads no words from a theme without words.json", () => {
    expect(readThemeWords({ "layout.html": "x" })).toEqual({ words: {} });
  });

  it.each(["url", "HREF", "src", "srcSet", "noteHtml"])("refuses the key %j", (key) => {
    const read = readThemeWords({ "words.json": JSON.stringify({ [key]: { en: "x" } }) });
    expect(read).toHaveProperty("error");
  });

  it("refuses broken JSON, a key without any language and an unknown language", () => {
    for (const src of ["{", '{"a":{}}', '{"a":{"xx":"y"}}'])
      expect(readThemeWords({ "words.json": src }), src).toHaveProperty("error");
  });

  it("makes a bad words.json an error of checkTheme", () => {
    const issues = checkTheme({ "words.json": '{"url":{"en":"x"}}' }).filter((i) => i.file === "words.json");
    expect(issues).toEqual([expect.objectContaining({ level: "error" })]);
  });
});
