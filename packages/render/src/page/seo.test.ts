import { describe, expect, it } from "vitest";
import { type Html, toHtml } from "../internal/html.js";
import { seoTags } from "./seo.js";
import { siteOf } from "./site.test-utils.js";

// Structured data in the <head>: core's node, a plugin's node on top, and no way out of the script tag.

const ctx = siteOf("en").ctx;
const ld = (head: Html) => {
  const m = toHtml(head).match(/<script type="application\/ld\+json">(.*?)<\/script>/s);
  return m?.[1] ?? "";
};

describe("structured data", () => {
  const article = { title: "Storm reaches the coast", path: "/en/storm/", type: "article" as const };

  it("gives a post core's Article node", () => {
    expect(JSON.parse(ld(seoTags({ ...article, publishedAt: "2026-12-20" }, ctx)))).toMatchObject({
      "@context": "https://schema.org",
      "@type": "Article",
      headline: "Storm reaches the coast",
      datePublished: "2026-12-20",
    });
  });

  it("gives a changed post dateModified, which a plugin node cannot replace", () => {
    const seo = { ...article, publishedAt: "2026-12-20", modifiedAt: "2026-12-21" };
    const structuredData = { "@type": "NewsArticle", dateModified: "1999-01-01" };
    expect(JSON.parse(ld(seoTags({ ...seo, structuredData }, ctx)))).toMatchObject({
      datePublished: "2026-12-20",
      dateModified: "2026-12-21",
    });
  });

  it("puts a plugin's @type and extra properties on the Article, while core's facts win", () => {
    const structuredData = { "@type": "NewsArticle", headline: "Forged", dateline: "Harbour town" };
    const node = JSON.parse(ld(seoTags({ ...article, structuredData }, ctx)));
    expect(node).toMatchObject({
      "@type": "NewsArticle",
      headline: "Storm reaches the coast",
      dateline: "Harbour town",
    });
  });

  it("keeps a plugin's list of types on the core node", () => {
    const structuredData = { "@type": ["VisualArtwork", "Product"], artMedium: "Oil" };
    const node = JSON.parse(ld(seoTags({ ...article, structuredData }, ctx)));
    expect(node).toMatchObject({ "@type": ["VisualArtwork", "Product"], artMedium: "Oil" });
  });

  it("gives a page without a core node the plugin's node alone", () => {
    const structuredData = { "@type": "Event", name: "Open day" };
    const node = JSON.parse(ld(seoTags({ title: "Open day", path: "/en/open-day/", structuredData }, ctx)));
    expect(node).toEqual({ "@context": "https://schema.org", "@type": "Event", name: "Open day" });
  });

  it("escapes every character that could close the tag or start markup, and line separators", () => {
    const structuredData = { "@type": "Thing", name: "</script><script>alert(1)</script> & \u2028" };
    const json = ld(seoTags({ ...article, structuredData }, ctx));
    expect(json).not.toMatch(/[<>&\u2028]/);
    expect(JSON.parse(json).name).toBe("</script><script>alert(1)</script> & \u2028");
  });

  it("keeps a right-to-left text as it is", () => {
    const structuredData = { "@type": "NewsArticle", alternativeHeadline: "طوفان به ساحل رسید" };
    const fa = siteOf("fa").ctx;
    expect(
      JSON.parse(ld(seoTags({ ...article, path: "/fa/storm/", structuredData }, fa))).alternativeHeadline,
    ).toBe("طوفان به ساحل رسید");
  });
});

describe("the picture of a page", () => {
  const seo = {
    title: "Harbour",
    path: "/en/works/harbour/",
    image: "/media/harbour.jpg",
    type: "article" as const,
  };

  it("has the site's address in front, for social cards and search engines", () => {
    const { href } = new URL(seo.image, ctx.site.url);
    expect(toHtml(seoTags(seo, ctx))).toContain(`<meta property="og:image" content="${href}">`);
    expect(JSON.parse(ld(seoTags(seo, ctx)))).toMatchObject({ image: [href] });
  });

  it("does not stop a private preview, which has no site address", () => {
    const preview = { ...ctx, site: { ...ctx.site, url: "" } };
    expect(toHtml(seoTags(seo, preview))).toContain('content="/media/harbour.jpg"');
  });
});
