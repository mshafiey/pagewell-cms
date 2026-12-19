import { describe, expect, it } from "vitest";
import { renderTemplate } from "../theme-engine.js";
import { ctx } from "./fixtures.test-utils.js";
import { PLATFORM_TEMPLATES, platformData } from "./platform.js";

const draw = (part: string, data: Record<string, unknown>) =>
  renderTemplate(PLATFORM_TEMPLATES[part] ?? [], data, PLATFORM_TEMPLATES);

describe("platform parts", () => {
  it("pw.languages marks the current language", () => {
    const locales = [
      {
        locale: "en",
        name: "English",
        url: "/en/",
        current: false,
        switch: { url: "/lang/en?next=%2Fen%2Fa%2F" },
      },
      { locale: "fa", name: "فارسی", url: "/fa/", current: true, switch: { url: "/fa/a/" } },
    ];
    expect(draw("pw.languages", { locales, words: { language: "زبان" } })).toBe(
      '<div class="pw-languages" role="group" aria-label="زبان"><a href="/lang/en?next=%2Fen%2Fa%2F" hreflang="en" lang="en" rel="nofollow">English</a> <a href="/fa/a/" hreflang="fa" lang="fa" aria-current="page">فارسی</a> </div>',
    );
  });

  it("pw.logo draws the brand's logo, with the site name when it has no alt text", () => {
    const brand = { logo: { url: "/media/2026/01/a.webp", alt: "", width: 200, height: 80 } };
    expect(draw("pw.logo", { brand, site: { name: "Studio" } })).toBe(
      '<img class="pw-logo" src="/media/2026/01/a.webp" alt="Studio" width="200" height="80" decoding="async">',
    );
    expect(draw("pw.logo", { brand: {}, site: { name: "Studio" } })).toBe("");
  });

  it("pw.pager shows the page numbers and the links before and after", () => {
    const pager = {
      pages: [
        { n: 1, url: "/c/", current: false },
        { n: 2, url: "/c/2/", current: true },
      ],
      newer: "/c/",
    };
    const html = draw("pw.pager", { pager });
    expect(html).toContain('<a href="/c/" rel="prev">←</a>');
    expect(html).toContain('<a href="/c/2/" aria-current="page">2</a>');
    expect(html).not.toContain('rel="next"');
    expect(draw("pw.pager", {})).toBe("");
  });

  it("pw.picture draws a section's photo or a post's cover, escaped, with its size", () => {
    const photo = { url: "/media/2026/12/a.webp", alt: 'A "cup"', width: 800, height: 600 };
    expect(draw("pw.picture", { photo })).toBe(
      '<img src="/media/2026/12/a.webp" alt="A &quot;cup&quot;" width="800" height="600" loading="lazy" decoding="async">',
    );
    expect(draw("pw.picture", { cover: { url: "/media/2026/12/b.webp" } })).toContain(
      'src="/media/2026/12/b.webp"',
    );
    expect(draw("pw.picture", {})).toBe("");
  });

  it("pw.search and pw.contactForm are the site's own forms, the query escaped", () => {
    const pw = platformData(ctx("fa"), "/fa/search/", '"><script>');
    const search = draw("pw.search", { pw });
    expect(search).toContain('action="/fa/search/"');
    expect(search).toContain("&quot;&gt;&lt;script&gt;");
    expect(search).not.toContain("<script>");
    expect(draw("pw.contactForm", { pw })).toContain('data-pw-form="contact"');
  });
});
