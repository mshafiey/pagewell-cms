import type { Locale, PublishedItem, Settings } from "@pagewell/schemas";
import type { ItemFilterCall, ItemFindCall, ItemListFind, ItemView } from "../../plugins/contract.js";
import { DEFAULT_PER_PAGE, type ItemPageEntry } from "../../plugins/item-pages.js";
import { pluginSettingsIn } from "../../plugins/settings.js";
import { isPluginOn } from "../../plugins/state.js";
import type { PublicDeps } from "../../public/public-deps.js";
import { chosenItems, type KeepRead, keptCounts } from "./items.kept.js";
import {
  ITEM_LIST_MAX_OFFSET,
  type ItemFilter,
  type ItemOrder,
  type ItemReader,
  type ItemWhere,
  itemReader,
} from "./items.public.js";

// The reads of plugin item pages (ADR 0042): published items only, only while the plugin is on.

/** The most reads one item view may make: its page stays a handful of queries. */
export const ITEM_VIEW_READS = 4;
/** The most reads a list may make for what a visitor chooses: its filters and their numbers (ADR 0106). */
export const ITEM_LIST_READS = 8;

/** A reader that fails after `max` calls, so a plugin cannot spend the request's query budget. */
function cappedReader(read: ItemReader, max: number): ItemReader {
  let used = 0;
  const counted =
    <A extends unknown[], R>(fn: (...a: A) => R) =>
    (...a: A): R => {
      if (++used > max) throw new Error(`An item page may read at most ${max} times`);
      return fn(...a);
    };
  const { item, items, list, count, values, byIds } = read;
  return {
    item: counted(item),
    items: counted(items),
    list: counted(list),
    count: counted(count),
    values: counted(values),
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
  /** What the visitor chose, as the plugin accepted it. Empty: the plain list. */
  chosen: Readonly<Record<string, string>>;
  /** What the plugin gives the template as `find`. */
  find?: Record<string, unknown>;
};

/** Only the names the page declares, each once, and never a long text. */
const PARAM_MAX = 100;
export const listParams = (entry: ItemPageEntry, query: URLSearchParams): Record<string, string> =>
  Object.fromEntries(
    (entry.page.list?.find?.params ?? []).flatMap((name) => {
      const value = query.get(name)?.trim();
      return value && value.length <= PARAM_MAX ? [[name, value]] : [];
    }),
  );

/** Keeps the declared names only, in their order, so that one choice has one address. */
const inOrder = (params: readonly string[], chosen: Readonly<Record<string, string>>) =>
  Object.fromEntries(params.flatMap((name) => (chosen[name] ? [[name, chosen[name]]] : [])));

/** What the visitor chose, together with the page's own filter: a choice can only take more away. */
async function listChoice(
  find: ItemListFind | undefined,
  call: ItemFindCall,
  asked: Readonly<Record<string, string>>,
): Promise<{ chosen: Record<string, string>; where?: ItemWhere; order?: ItemOrder }> {
  const own = call.filter;
  const choice = find && Object.keys(asked).length > 0 ? await find.choose({ ...call, asked }) : null;
  if (!find || !choice) return { chosen: {}, ...(own && { where: own }) };
  return {
    chosen: inOrder(find.params, choice.chosen),
    where: [...(own ? [own] : []), ...(choice.where ?? [])],
    ...(choice.order && { order: choice.order }),
  };
}

/**
 * Page `n` of a type's list page, or null (no list, off, past the last page or the bound). Two queries, and up to `ITEM_LIST_READS`
 * more for a list a visitor can narrow (`asked`: `listParams` of the address). `keep` saves the counts that are the same on every page,
 * and which items a visitor's choice has.
 */
export async function findLiveItemList(
  deps: Pick<PublicDeps, "db">,
  settings: Settings,
  entry: ItemPageEntry,
  locale: Locale,
  n: number,
  asked: Readonly<Record<string, string>> = {},
  keep?: KeepRead,
): Promise<ItemListPage | null> {
  const list = entry.page.list;
  if (!list || !itemPageServed(settings, entry, locale)) return null;
  const perPage = list.perPage ?? DEFAULT_PER_PAGE;
  if (!pageInBounds(n, perPage)) return null;
  const at = itemLocaleFor(settings, entry, locale);
  const call = settingsCall(settings, entry);
  const own = itemPageFilter(settings, entry);
  const read = keep ? keptCounts(itemReader(deps.db), keep, own) : itemReader(deps.db);
  const shown: ItemFindCall = {
    ...{ ...call, locale, itemLocale: at },
    read: cappedReader(read, ITEM_LIST_READS),
    ...(own && { filter: own }),
  };
  const { chosen, where, order } = await listChoice(list.find, shown, asked);
  const query = {
    ...{ limit: perPage, offset: (n - 1) * perPage },
    ...(where && { where }),
    ...(order && { order }),
  };
  const page = async () => {
    if (keep && Object.keys(chosen).length > 0)
      return chosenItems(deps.db, read, keep, entry.type, at, query);
    const [rows, total] = await Promise.all([
      read.list(entry.type, at, query),
      read.count(entry.type, at, where),
    ]);
    return { rows, total };
  };
  const [{ rows, total }, find] = await Promise.all([page(), list.find?.more?.({ ...shown, chosen })]);
  const pages = itemListPageCount(total, perPage);
  if (n > 1 && (rows.length === 0 || n > pages)) return null;
  const cards = rows.map((r) => ({ slug: r.slug, data: list.card(r, locale, call) }));
  return { title: list.title(locale), cards, total, perPage, pages, chosen, ...(find && { find }) };
}
