// The head tags of every page: search engines, social cards, structured data, ownership checks.
import { LOCALES } from "@pagewell/i18n";
import { type Html, html, raw } from "../internal/html.js";
import type { RenderContext, Seo } from "./types.js";

/** For every frame that shows a page in the admin panel: its scripts never run there (the sandbox blocks them too). */
export const NO_SCRIPTS = `<meta http-equiv="Content-Security-Policy" content="script-src 'none'">`;

/** Structured data: `Article` for posts, `Organization` for the home page. `<` is escaped so it cannot close the tag. */
function jsonLd(seo: Seo, c: RenderContext, url: string, image?: string): Html {
  const data =
    seo.type === "article"
      ? {
          "@type": "Article",
          headline: seo.title,
          url,
          ...(image && { image: [image] }),
          ...(seo.publishedAt && { datePublished: seo.publishedAt }),
          ...(seo.author && { author: { "@type": "Person", name: seo.author } }),
          publisher: { "@type": "Organization", name: c.site.name },
        }
      : seo.path === c.links.home
        ? { "@type": "Organization", name: c.site.name, url: c.site.url }
        : undefined;
  if (!data) return html``;
  const json = JSON.stringify({ "@context": "https://schema.org", ...data }).replace(/</g, "\\u003c");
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
  const imageUrl = seo.image ? new URL(seo.image, c.site.url).href : undefined;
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
