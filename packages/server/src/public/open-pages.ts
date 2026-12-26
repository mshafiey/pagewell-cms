import {
  closedForSearch,
  inSitemap,
  isPluginOn,
  itemLocaleFor,
  itemPageFilter,
  itemPages,
  listCategoryNames,
  listLiveAddresses,
  listLiveItemAddresses,
  type PluginRegistry,
  type PublicDeps,
} from "@pagewell/core/public";
import { href } from "@pagewell/render";
import type { Locale, Settings } from "@pagewell/schemas";
import type { SitemapEntry } from "./feeds.js";

// The pages search engines may see: for the sitemaps, and for the message about changed pages (ADR 0104).

export const SITEMAP_LIMIT = 5000;

type Site = { deps: PublicDeps; origin: string; plugins: PluginRegistry; settings: Settings };

/**
 * The pages of plugin items that opted in to the sitemap, while their plugin is on: one query per type, and
 * one more for a type that closes pages for search engines. When that check fails there is no sitemap: search
 * engines keep the last one, where a shorter one would say that pages are gone.
 */
async function itemAddresses({ deps, plugins, settings }: Site, locale: Locale) {
  const entries = itemPages(plugins).filter(
    (e) => inSitemap(e.page) && isPluginOn(settings.plugins, e.pluginId),
  );
  const lists = await Promise.all(
    entries.map(async (entry) => {
      const at = itemLocaleFor(settings, entry, locale);
      const where = itemPageFilter(settings, entry);
      const [rows, closed] = await Promise.all([
        listLiveItemAddresses(deps.db, entry.type, at, SITEMAP_LIMIT, where),
        closedForSearch(deps, settings, entry, locale),
      ]);
      return rows
        .filter((r) => !closed.has(r.slug))
        .map((r) => ({ parts: [entry.page.base, r.slug], lastmod: r.publishedAt ?? undefined }));
    }),
  );
  return lists.flat();
}

/** Every open page of one language, at most `SITEMAP_LIMIT`. Two queries, and those of the plugins' types. */
export async function openPages(site: Site, locale: Locale): Promise<SitemapEntry[]> {
  const { deps, origin } = site;
  const url = (parts: string[]) => new URL(href(locale, parts), origin).href;
  const [rows, cats, items] = await Promise.all([
    listLiveAddresses(deps, locale, SITEMAP_LIMIT),
    listCategoryNames(deps, locale),
    itemAddresses(site, locale),
  ]);
  const addresses = rows.map((r) => ({ loc: url([r.slug]), lastmod: r.updatedAt }));
  const catUrls = cats.map((r) => ({ loc: url(["category", r.slug]) }));
  const itemUrls = items.map((i) => ({ loc: url(i.parts), lastmod: i.lastmod }));
  return [{ loc: url([]) }, ...catUrls, ...addresses, ...itemUrls].slice(0, SITEMAP_LIMIT);
}
