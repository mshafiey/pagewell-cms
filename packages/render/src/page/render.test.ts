import { describe, expect, it } from "vitest";
import { ctx } from "./fixtures.test-utils.js";
import { mark } from "./pick.js";
import { renderPage, renderUnderConstruction } from "./render.js";
import { postRouteData } from "./route-data.js";
import { row, SETTINGS, siteOf } from "./site.test-utils.js";

const brand = SETTINGS.brand ?? {
  look: { accent: "#000000", base: "white", font: "modern", size: "md", corners: "soft" },
};
const theme = (layout: string) => ({
  files: { "layout.html": layout, "theme.css": ".x{}" },
  updatedAt: layout,
});

describe("renderPage", () => {
  it("writes the head with SEO tags, the brand, the platform CSS and the theme's CSS in that order", () => {
    const c = ctx("en");
    const out = renderPage(
      theme("<p>{{site.name}}</p>"),
      { ctx: c, brand },
      { title: "Hi", path: "/en/" },
      "home",
      {
        site: { name: "A & B" },
      },
    );
    expect(out).toMatch(/^<!doctype html>\n<html lang="en" dir="ltr">/);
    expect(out).toContain("<title>Hi · My site</title>");
    expect(out).toContain('<link rel="canonical" href="https://example.com/en/">');
    expect(out.indexOf("--brand-accent")).toBeLessThan(out.indexOf(".fld,"));
    expect(out.indexOf(".fld,")).toBeLessThan(out.indexOf(".x{}"));
    expect(out).toContain("<body><p>A &amp; B</p></body>");
  });

  it("plays the videos of a post's text on the page, with the site script once and only when needed", () => {
    const site = siteOf("fa");
    const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } } as const;
    const draw = (content: (typeof film)[]) => {
      const post = { ...row(1), body: { type: "doc" as const, content } };
      const data = postRouteData(site, post, { tags: [], cards: [] });
      return renderPage(theme("{{post.bodyHtml}}"), { ctx: site.ctx, brand }, seo, "post", data);
    };
    const seo = { title: "T", path: "/fa/a/" };
    const out = draw([film, film]);
    expect(out.match(/data-pw-embed="/g)).toHaveLength(2);
    expect(out).toContain('aria-label="پخش ویدیو"');
    expect(out.match(/src="\/ui\.js"/g)).toHaveLength(1);
    expect(draw([])).not.toContain("/ui.js");
  });

  it("sends the language switch to this page's copy, through the address that remembers the choice", () => {
    const locales = [
      { locale: "en", url: "/en/", current: true },
      { locale: "fa", url: "/fa/", current: false },
    ];
    const seo = { title: "T", path: "/en/a/", alternates: [{ locale: "fa" as const, path: "/fa/b/" }] };
    const out = renderPage(
      theme("{{#locales}}[{{switch.url}}]{{/locales}}"),
      { ctx: ctx("en"), brand },
      seo,
      "page",
      {
        locales,
      },
    );
    expect(out).toContain("[/en/][/lang/fa?next=%2Ffa%2Fb%2F]");
  });

  it("turns marks into addresses in the editor's preview only", () => {
    const data = { site: { name: mark("Name", "texts.name") } };
    const layout = theme("<h1>{{site.name}}</h1>");
    const seo = { title: "T", path: "/" };
    expect(renderPage(layout, { ctx: ctx("en", { pick: true }), brand }, seo, "home", data)).toContain(
      '<h1 data-r="texts.name">Name</h1>',
    );
  });

  it("never lets theme CSS close the style tag", () => {
    const files = { "layout.html": "x", "theme.css": "</style><script>alert(1)</script>" };
    const out = renderPage(
      { files, updatedAt: "bad-css" },
      { ctx: ctx("en"), brand },
      { title: "T", path: "/" },
      "home",
      {},
    );
    expect(out).not.toContain("</style><script>");
    expect(out.match(/<\/style>/g)).toHaveLength(1);
  });

  it("re-reads a theme when it changed", () => {
    const seo = { title: "T", path: "/" };
    const site = { ctx: ctx("en"), brand };
    expect(renderPage({ files: { "layout.html": "one" }, updatedAt: "1" }, site, seo, "home", {})).toContain(
      "one",
    );
    expect(renderPage({ files: { "layout.html": "two" }, updatedAt: "2" }, site, seo, "home", {})).toContain(
      "two",
    );
  });
});

describe("renderUnderConstruction", () => {
  it("shows the site name and one line in the page's language, and asks search engines to stay away", () => {
    const out = renderUnderConstruction(ctx("fa"), { title: "T", path: "/fa/" });
    expect(out).toContain('dir="rtl"');
    expect(out).toContain("<h1>سایت من</h1>");
    expect(out).toContain('<meta name="robots" content="noindex">');
  });
});
