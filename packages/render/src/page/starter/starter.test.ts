import { BlockSchema, type Locale, ROUTE_TYPES } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { checkTheme } from "../../theme-checks.js";
import { renderPage } from "../render.js";
import { routesOf } from "../site.test-utils.js";
import { STARTER_LIVE, STARTER_THEME } from "./index.js";

const drawAll = (locale: Locale) => {
  const { site, routes } = routesOf(locale);
  return Object.fromEntries(
    ROUTE_TYPES.map((type) => [
      type,
      renderPage(STARTER_LIVE, site, { title: "T", path: "/" }, type, routes[type]),
    ]),
  );
};

describe("starter theme", () => {
  it("passes the theme checks", () => {
    expect(checkTheme(STARTER_THEME).filter((i) => i.level === "error")).toEqual([]);
  });

  it("has a part for every kind of section", () => {
    for (const o of BlockSchema.options)
      expect(STARTER_THEME, o.shape.type.value).toHaveProperty(`section-${o.shape.type.value}.html`);
    const kinds = BlockSchema.options.map((o) => o.shape.type.value as string);
    expect(checkTheme(STARTER_THEME, kinds)).toEqual([]);
  });

  for (const locale of ["en", "fa"] as const) {
    it(`draws every route type in ${locale} with the frame and no template left over`, () => {
      for (const [type, html] of Object.entries(drawAll(locale))) {
        expect(html, type).toContain('<header class="hdr">');
        expect(html, type).toContain('<main id="main">');
        expect(html, type).toContain('<footer class="ftr">');
        expect(html, type).not.toMatch(/\{\{|undefined|\[object/);
      }
    });
  }

  it("is right to left in Persian, with the language links and dates in Persian digits", () => {
    const { post } = drawAll("fa");
    expect(post).toContain('<html lang="fa" dir="rtl">');
    expect(post).toContain('class="pw-languages"');
    expect(post).toMatch(/<time datetime="[^"]+">[۰-۹]/);
    expect(post).toContain("--brand-digits:persian");
  });

  it("is left to right in English, with Latin digits", () => {
    const { home } = drawAll("en");
    expect(home).toContain('<html lang="en" dir="ltr">');
    expect(home).toContain("--brand-digits:decimal");
  });

  it("draws the home page's sections, the newest posts and the server-made form", () => {
    const { home } = drawAll("en");
    expect(home).toContain('class="s s-hero');
    expect(home).toMatch(
      /class="s s-latest-posts"><div class="in"><h2>New<\/h2><div class="cards"><article class="card">/,
    );
    expect(home).toContain("<summary>Why?</summary>");
    expect(home).toContain('data-pw-form="newsletter"');
  });

  it("shows a post with its body, author, tags and the post after it", () => {
    const { post } = drawAll("en");
    expect(post).toContain('<div class="prose"><p dir="auto">Body</p></div>');
    expect(post).toContain("By Sam");
    expect(post).toContain("<li>rain</li>");
    expect(post).toContain('rel="next"');
  });

  it("the phone menu and the computer menu use the CSS of their screen size", () => {
    expect(STARTER_THEME["theme.css"]).toContain(
      "@media (min-width:720px){.bar>.nav{display:block}.burger{display:none}",
    );
  });
});
