import type { Locale, PublishedItem, Settings } from "@pagewell/schemas";
import type { ItemFilterCall, ItemView } from "../../plugins/contract.js";
import { DEFAULT_PER_PAGE, type ItemPageEntry } from "../../plugins/item-pages.js";
import { pluginSettingsIn } from "../../plugins/settings.js";
import { isPluginOn } from "../../plugins/state.js";
import type { PublicDeps } from "../../public/public-deps.js";
import { ITEM_LIST_MAX_OFFSET, type ItemFilter, type ItemReader, itemReader } from "./items.public.js";

// The reads of plugin item pages (ADR 0042): published items only, only while the plugin is on.

/** The most reads one item view may make: its page stays a handful of queries. */
export const ITEM_VIEW_READS = 4;

/** A reader that fails after `max` calls, so a plugin cannot spend the request's query budget. */
function cappedReader(read: ItemReader, max: number): ItemReader {
  let used = 0;
  const counted =
    <A extends unknown[], R>(fn: (...a: A) => R) =>
    (...a: A): R => {
      if (++used > max) throw new Error(`An item page view may read at most ${max} times`);
      return fn(...a);
    };
  const { item, items, list, count, byIds } = read;
  return {
    item: counted(item),
    items: counted(items),
    list: counted(list),
    count: counted(count),
    byIds: counted(byIds),
  };
}

/** The page is served: a language of the site, and its plugin is on. */
export const itemPageServed = (settings: Settings, entry: ItemPageEntry, locale: Locale) =>
  settings.locales.includes(locale) && isPluginOn(settings.plugins, entry.pluginId);

/** Where the items are saved: the page's language, or the main one for items of every language. */
export const itemLocaleFor = (settings: Settings, entry: ItemPageEntry, locale: Locale): Locale =>
  entry.page.itemLocale === "main" ? settings.defaultLocale : locale;

/** How the plugin's page reads its own current settings. */
const settingsCall = (settings: Settings, entry: ItemPageEntry): ItemFilterCall => ({
  settings: (schema) => pluginSettingsIn(settings, entry.pluginId, schema),
});

/** The page's `filter` for the plugin's current settings: which published items have pages. */
export const itemPageFilter = (settings: Settings, entry: ItemPageEntry): ItemFilter | undefined =>
  entry.page.filter?.(settingsCall(settings, entry)) ?? undefined;

/**
 * The slugs of the published items whose page in `locale` search engines may not see yet (ADR 0103), or
 * whether the one with `slug` is among them. No query for a type without the rule. Throws when the plugin's
 * check fails: the caller then keeps the pages closed.
 */
export async function closedForSearch(
  { db }: Pick<PublicDeps, "db">,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  slug?: string,
): Promise<ReadonlySet<string>> {
  const slugs = await entry.page.closedForSearch?.({
    db,
    locale,
    locales: settings.locales,
    ...settingsCall(settings, entry),
    ...(slug !== undefined && { slug }),
  });
  return new Set(slugs);
}

export type ItemPageView = { item: PublishedItem; view: ItemView };

/**
 * One item as its page shows it. Takes the item it is given, so a later preview can pass a draft
 * through the same view. `null`: the view refused it.
 */
export async function viewItem(
  deps: Pick<PublicDeps, "db">,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  item: PublishedItem,
): Promise<ItemPageView | null> {
  const view = await entry.page.view({
    item,
    locale,
    read: cappedReader(itemReader(deps.db), ITEM_VIEW_READS),
    ...settingsCall(settings, entry),
  });
  return view ? { item, view } : null;
}

/** The published item at `/<locale>/<base>/<slug>/` with its view, or null (a 404). One query plus the view's. */
export async function findLiveItemPage(
  deps: Pick<PublicDeps, "db">,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  slug: string,
): Promise<ItemPageView | null> {
  if (!itemPageServed(settings, entry, locale)) return null;
  const at = itemLocaleFor(settings, entry, locale);
  const item = await itemReader(deps.db).item(entry.type, at, slug, itemPageFilter(settings, entry));
  return item && viewItem(deps, settings, entry, locale, item);
}

/** The highest list page number an address may carry (`/<base>/<n>/`). */
export const ITEM_LIST_MAX_PAGE = 999;

/**
 * How many pages a list has: as many as hold its items, within the reader's offset bound and the
 * page numbers the address takes. The route, the read and the pager all use this one rule.
 */
export const itemListPageCount = (total: number, perPage: number): number =>
  Math.min(Math.ceil(total / perPage), Math.floor(ITEM_LIST_MAX_OFFSET / perPage) + 1, ITEM_LIST_MAX_PAGE);

/** A page number a list may have at all, before any read. */
const pageInBounds = (n: number, perPage: number) =>
  Number.isInteger(n) && n >= 1 && n <= itemListPageCount(Number.MAX_SAFE_INTEGER, perPage);

export type ItemListPage = {
  title: string;
  cards: { slug: string; data: Record<string, unknown> }[];
  total: number;
  perPage: number;
  /** Pages the pager may link to (`itemListPageCount`). */
  pages: number;
};

/** Page `n` of a type's list page, or null (no list, off, past the last page or the bound). Two queries. */
export async function findLiveItemList(
  deps: Pick<PublicDeps, "db">,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  n: number,
): Promise<ItemListPage | null> {
  const list = entry.page.list;
  if (!list || !itemPageServed(settings, entry, locale)) return null;
  const perPage = list.perPage ?? DEFAULT_PER_PAGE;
  if (!pageInBounds(n, perPage)) return null;
  const at = itemLocaleFor(settings, entry, locale);
  const read = itemReader(deps.db);
  const where = itemPageFilter(settings, entry);
  const [rows, total] = await Promise.all([
    read.list(entry.type, at, { limit: perPage, offset: (n - 1) * perPage, ...(where && { where }) }),
    read.count(entry.type, at, where),
  ]);
  const pages = itemListPageCount(total, perPage);
  if (n > 1 && (rows.length === 0 || n > pages)) return null;
  const call = settingsCall(settings, entry);
  const cards = rows.map((r) => ({ slug: r.slug, data: list.card(r, locale, call) }));
  return { title: list.title(locale), cards, total, perPage, pages };
}
