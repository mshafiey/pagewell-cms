import {
  type ItemFilter,
  type ItemPageEntry,
  isPluginOn,
  itemPageFilter,
  itemPages,
  type PluginRegistry,
  type SearchHit,
  searchContent,
} from "@pagewell/core/public";
import { href, type Seo, siteBase, UI } from "@pagewell/render";
import type { Locale, PluginState, Settings } from "@pagewell/schemas";
import type { Context } from "hono";
import type { PublicEnv } from "../env.js";
import { drawPage } from "./draw.js";
import { loadSite } from "./site.js";

// The search page and the 404 page: both are never indexed.

type C = Context<PublicEnv>;

/** A half emoji would make `encodeURIComponent` throw. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/g;
const SEARCH_PAGE_SIZE = 10;
const SEARCH_MAX_OFFSET = 500;
const MAX_QUERY = 100;

/** The visitor's words: at most 100 characters, never a broken one. */
const searchWords = (raw: string | undefined) =>
  Array.from((raw ?? "").replace(LONE_SURROGATE, "\uFFFD").trim())
    .slice(0, MAX_QUERY)
    .join("");

/** The item pages that opted in to search, while their plugin is on. */
const searchedPages = (plugins: PluginRegistry, on: PluginState) =>
  itemPages(plugins).filter((e) => e.page.search && isPluginOn(on, e.pluginId));

/** Each searched type's page filter: search finds only the items the page shows (ADR 0046). */
function pageFilters(pages: readonly ItemPageEntry[], settings: Settings) {
  const out: Record<string, ItemFilter> = {};
  for (const e of pages) {
    const where = itemPageFilter(settings, e);
    if (where) out[e.type.id] = where;
  }
  return out;
}

/** A hit's address: a post or page at `/{locale}/{slug}/`, an item at `/{locale}/{base}/{slug}/`, the home page at `/{locale}/`. */
const hitPath = (h: SearchHit, bases: ReadonlyMap<string, string>) => {
  const base = h.itemType && bases.get(h.itemType);
  if (h.isHome) return href(h.locale as Locale);
  return href(h.locale as Locale, base ? [base, h.slug] : [h.slug]);
};

/** `/{locale}/search/?q=`: ten hits a page (`?o=` is the offset), never cached, never indexed. */
export async function searchPage(c: C, locale: Locale, plugins: PluginRegistry = []) {
  const live = await loadSite(c, locale);
  if (!live.localeOk) return null;
  const { settings } = live.site;
  const pages = searchedPages(plugins, settings.plugins);
  const bases = new Map(pages.map((e) => [e.type.id, e.page.base]));
  const q = searchWords(c.req.query("q"));
  const asked = Number(c.req.query("o"));
  const offset = Number.isInteger(asked) && asked >= 0 && asked <= SEARCH_MAX_OFFSET ? asked : 0;
  const found = q
    ? await searchContent(c.get("deps"), {
        q,
        locale,
        limit: SEARCH_PAGE_SIZE,
        offset,
        itemTypes: [...bases.keys()],
        itemFilters: pageFilters(pages, settings),
      })
    : { items: [], hasMore: false };
  const action = href(locale, ["search"]);
  const next = offset + SEARCH_PAGE_SIZE;
  // The language switch keeps the search words (not an SEO alternate: the page is noindex).
  const keep = q ? `?q=${encodeURIComponent(q)}` : "";
  const alternates = live.site.settings.locales.map((l) => ({
    locale: l,
    path: `${href(l, ["search"])}${keep}`,
  }));
  const seo: Seo = { title: UI[locale].search, path: action, noindex: true, alternates };
  const search = {
    query: q,
    // The search service makes them: escaped text with only <mark> tags.
    hits: found.items.map((h) => ({
      titleHtml: h.title,
      snippetHtml: h.snippet,
      url: hitPath(h, bases),
    })),
    ...(found.hasMore &&
      next <= SEARCH_MAX_OFFSET && { more: { url: `${action}?q=${encodeURIComponent(q)}&o=${next}` } }),
  };
  const data = () => ({ site: live.site, data: { ...siteBase(live.site), search } });
  return drawPage(live, seo, "search", data, c.get("deps").log, q);
}

/** In the address's language when the site uses it, else in the main language. */
export async function notFoundPage(c: C, locale: Locale | undefined) {
  const live = await loadSite(c, locale);
  const seo: Seo = { title: UI[live.site.ctx.locale].notFoundTitle, path: c.req.path, noindex: true };
  const data = () => ({ site: live.site, data: { ...siteBase(live.site), path: c.req.path } });
  return drawPage(live, seo, "not-found", data, c.get("deps").log);
}
