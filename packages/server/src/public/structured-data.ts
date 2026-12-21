import {
  type ItemPageEntry,
  type ItemPageView,
  itemStructuredData,
  type LivePost,
  type LivePostFields,
  type Logger,
  postStructuredData,
} from "@pagewell/core/public";
import type { Seo, SiteView } from "@pagewell/render";

// The plugins' schema.org data for live pages (never a guest preview): built from the published rows
// the page shows, checked by core, and dropped with a log line when it does not fit.

const refused = (log: Logger) => (plugin: string) => log.warn("plugin structured data refused", { plugin });

/** The page's absolute address and, when it has one, its image's. */
function addresses(site: SiteView, seo: Seo) {
  const base = site.ctx.site.url;
  return {
    url: `${base}${seo.path}`,
    ...(seo.image && { imageUrl: new URL(seo.image, base).href }),
  };
}

/** A live post's SEO with the first plugin's node on its `Article`. */
export function withPostData(
  site: SiteView,
  seo: Seo,
  post: LivePost,
  facts: { categorySlug: string | null; tags: readonly string[]; postFields: LivePostFields },
  log: Logger,
): Seo {
  const { id, title, summary, publishedAt, authorName } = post;
  const { postFields, ...more } = facts;
  const call = {
    post: { id, title, summary, publishedAt, authorName, ...more },
    postFields,
    locale: site.ctx.locale,
    ...addresses(site, seo),
  };
  const node = postStructuredData(site.settings, call, refused(log));
  return node ? { ...seo, structuredData: node } : seo;
}

/** A live plugin item page's SEO with its content type's node. */
export function withItemData(
  site: SiteView,
  seo: Seo,
  entry: ItemPageEntry,
  { item, view }: ItemPageView,
  log: Logger,
): Seo {
  const call = { item, view, locale: site.ctx.locale, ...addresses(site, seo) };
  const node = itemStructuredData(site.settings, entry, call, refused(log));
  return node ? { ...seo, structuredData: node } : seo;
}
