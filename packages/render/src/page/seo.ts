// The head tags of every page: search engines, social cards, structured data, ownership checks.
import { LOCALES } from "@pagewell/i18n";
import { type Html, html, raw } from "../internal/html.js";
import type { RenderContext, Seo } from "./types.js";

/** For every frame that shows a page in the admin panel: its scripts never run there (the sandbox blocks them too). */
export const NO_SCRIPTS = `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`;

/** Core's own node: `Article` for posts and item pages, `Organization` for the home page. */
function coreNode(seo: Seo, c: RenderContext, url: string, image?: string) {
  if (seo.type === "article")
    return {
      "@type": "Article",
      headline: seo.title,
      url,
      ...(image && { image: [image] }),
      ...(seo.publishedAt && { datePublished: seo.publishedAt }),
      ...(seo.modifiedAt && { dateModified: seo.modifiedAt }),
      ...(seo.author && { author: { "@type": "Person", name: seo.author } }),
      publisher: { "@type": "Organization", name: c.site.name },
    };
  return seo.path === c.links.home
    ? { "@type": "Organization", name: c.site.name, url: c.site.url }
    : undefined;
}

/** Characters that could end the script element or start markup, written as JSON escapes instead. */
const JSON_ESCAPES: Record<string, string> = {
  "<": "\\u003c",
  ">": "\\u003e",
  "&": "\\u0026",
  "\u2028": "\\u2028",
  "\u2029": "\\u2029",
};

/**
 * Structured data: core's node, with a plugin's node (`seo.structuredData`) on top: its `@type` and
 * extra properties, while core's facts (title, address, date, writer) win. A page without a core
 * node gets the plugin's alone. Escaped so no value can close the tag.
 */
function jsonLd(seo: Seo, c: RenderContext, url: string, image?: string): Html {
  const own = coreNode(seo, c, url, image);
  const extra = seo.structuredData;
  const data = own && extra ? { ...extra, ...own, "@type": extra["@type"] } : (own ?? extra);
  if (!data) return html``;
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(
    /[<>&\u2028\u2029]/g,
    (ch) => JSON_ESCAPES[ch] ?? ch,
  );
  return html`<script type="application/ld+json">${raw(json)}</script>`;
}

export function seoTags(seo: Seo, c: RenderContext): Html {
  const url = `${c.site.url}${seo.path}`;
  // A home page's own title often has the site's name in it already.
  const named = seo.path === c.links.home ? seo.title.includes(c.site.name) : seo.title === c.site.name;
  const title = named ? seo.title : `${seo.title} · ${c.site.name}`;
  const desc = seo.description
    ? html`<meta name="description" content="${seo.description}"><meta property="og:description" content="${seo.description}">`
    : html``;
  // A private preview has no site address: the picture's own path is enough there.
  const imageUrl = seo.image && c.site.url ? new URL(seo.image, c.site.url).href : seo.image;
  const image = imageUrl ? html`<meta property="og:image" content="${imageUrl}">` : html``;
  const alternates = (seo.alternates ?? []).map(
    (a) => html`<link rel="alternate" hreflang="${a.locale}" href="${c.site.url}${a.path}">`,
  );
  const def = (seo.alternates ?? []).find((a) => a.locale === c.defaultLocale);
  const xDefault = def
    ? html`<link rel="alternate" hreflang="x-default" href="${c.site.url}${def.path}">`
    : html``;
  const robots = seo.noindex ? html`<meta name="robots" content="noindex">` : html``;
  return html`<title>${title}</title>${desc}<link rel="canonical" href="${url}">${alternates}${xDefault}${robots}<link rel="alternate" type="application/rss+xml" title="${c.site.name}" href="${c.site.url}/rss-${c.locale}.xml"><link rel="icon" href="/favicon.svg" type="image/svg+xml">
<meta property="og:type" content="${seo.type ?? "website"}"><meta property="og:title" content="${seo.title}"><meta property="og:url" content="${url}"><meta property="og:site_name" content="${c.site.name}"><meta property="og:locale" content="${LOCALES[c.locale].og}">${image}${jsonLd(seo, c, url, imageUrl)}<meta name="twitter:card" content="${seo.image ? "summary_large_image" : "summary"}">`;
}

/** Google and Bing ownership meta tags, on the home page only. */
export function verificationTags(c: RenderContext, seo: Seo): Html {
  const v = c.verification;
  if (!v || seo.path !== c.links.home) return html``;
  const google = v.google ? html`<meta name="google-site-verification" content="${v.google}">` : html``;
  const bing = v.bing ? html`<meta name="msvalidate.01" content="${v.bing}">` : html``;
  return html`${google}${bing}`;
}
