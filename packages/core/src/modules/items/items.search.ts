import type { Locale } from "@pagewell/schemas";
import type { Db } from "../../db/db.js";
import type { ContentType } from "../../plugins/contract.js";
import { type IndexRow, replaceIndex } from "../search/search.repo.js";
import { indexText } from "../search/search.text.js";
import { readSettingValue } from "../settings/settings.repo.js";

/**
 * Keeps an item's search rows in step with its live copy (ADR 0042): only types whose page has a
 * `search` function. `data` null: off the site, no rows. A one-language item gets one row; an item
 * of every language (`itemLocale: "main"`) gets one row per site language. 1–3 queries.
 */
export async function indexItem(
  db: Db,
  type: ContentType,
  item: { id: string; locale: string },
  data: Record<string, unknown> | null,
): Promise<void> {
  const search = type.page?.search;
  if (!search) return;
  const locales =
    data && type.page?.itemLocale === "main"
      ? ((await readSettingValue<Locale[]>(db, "locales")) ?? [item.locale as Locale])
      : [item.locale as Locale];
  const rows: IndexRow[] = [];
  for (const locale of data ? locales : []) {
    const words = search(data, locale);
    if (words)
      rows.push({ locale, title: indexText(words.title, locale), body: indexText(words.text, locale) });
  }
  await replaceIndex(db, { type: "item", id: item.id, rows });
}
