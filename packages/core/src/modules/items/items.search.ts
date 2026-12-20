import type { Locale } from "@pagewell/schemas";
import type { Db } from "../../db/db.js";
import type { ContentType } from "../../plugins/contract.js";
import { type IndexEntry, type IndexRow, replaceIndex } from "../search/search.repo.js";
import { indexText } from "../search/search.text.js";
import { readSettingValue } from "../settings/settings.repo.js";

type Data = Record<string, unknown>;

/** True when an item of this type is found in every site language, not only its own. */
export const indexedInEveryLocale = (type: ContentType) => type.page?.itemLocale === "main";

/**
 * The search rows of one item's live copy (ADR 0042): only types whose page has a `search`
 * function. `data` null: off the site, no rows. A one-language item gets one row; an item of every
 * language (`itemLocale: "main"`) gets one row per site language (`siteLocales`). No query.
 */
export function itemIndexEntry(
  type: ContentType,
  item: { id: string; locale: string },
  data: Data | null,
  siteLocales: readonly Locale[],
): IndexEntry {
  const search = type.page?.search;
  const locales = indexedInEveryLocale(type) && siteLocales.length ? siteLocales : [item.locale as Locale];
  const rows: IndexRow[] = [];
  for (const locale of data && search ? locales : []) {
    const words = search?.(data, locale);
    if (words)
      rows.push({ locale, title: indexText(words.title, locale), body: indexText(words.text, locale) });
  }
  return { type: "item", id: item.id, rows };
}

/** The rows of live items (published copy only, never the draft), each by its type in `types`. No query. */
export function liveItemEntries(
  types: readonly ContentType[],
  rows: readonly { id: string; type: string; locale: string; published?: Data | null }[],
  siteLocales: readonly Locale[],
): IndexEntry[] {
  return rows.flatMap((row) => {
    const type = types.find((t) => t.id === row.type);
    return type ? [itemIndexEntry(type, row, row.published ?? null, siteLocales)] : [];
  });
}

/** The site languages, read only when one of `types` needs them (else none). 0–1 queries. */
export async function siteLocalesFor(db: Db, types: readonly ContentType[]): Promise<Locale[]> {
  if (!types.some(indexedInEveryLocale)) return [];
  return (await readSettingValue<Locale[]>(db, "locales")) ?? [];
}

/** Keeps an item's search rows in step with its live copy, after a publish or an unpublish. 1–3 queries. */
export async function indexItem(
  db: Db,
  type: ContentType,
  item: { id: string; locale: string },
  data: Data | null,
): Promise<void> {
  if (!type.page?.search) return;
  const locales = data ? await siteLocalesFor(db, [type]) : [];
  await replaceIndex(db, itemIndexEntry(type, item, data, locales));
}
