import { type List, type Locale, listMainField, type Menu, parseSitePartKey } from "@pagewell/schemas";
import type { PartData } from "./parts.js";

// What a change leaves empty, found in the parts it changed (no reads). The editor's own Check is in the
// admin; this short list is what the AI tells the owner it still has to fill.

const EMPTY_MAX = 10;

function pageGaps(key: string, page: PartData["page"], locales: Locale[]): string[] {
  const has = new Set(page.translations.map((t) => t.locale));
  return [
    ...locales.filter((l) => !has.has(l)).map((l) => `${key}: no ${l} version`),
    ...page.translations.filter((t) => t.blocks.length === 0).map((t) => `${key} (${t.locale}): no sections`),
  ];
}

function listGaps(key: string, list: List, locales: Locale[]): string[] {
  if (list.entries.length === 0) return [`${key}: no entries`];
  const main = listMainField(list.type);
  return locales.flatMap((l) => {
    const words = (e: List["entries"][number]) => e.texts.find((t) => t.locale === l) as object | undefined;
    const missing = list.entries.filter((e) => !(words(e) as Record<string, unknown> | undefined)?.[main]);
    return missing.length > 0 ? [`${key}: ${missing.length} entries have no ${main} in ${l}`] : [];
  });
}

function textsGaps(key: string, texts: PartData["texts"], locales: Locale[]): string[] {
  return locales
    .filter((l) => !texts.siteName.some((n) => n.locale === l && n.name))
    .map((l) => `${key}: no site name in ${l}`);
}

/** At most a few lines, each `<part key>: <what is empty>`. */
export function stillEmpty(parts: { key: string; data: unknown }[], locales: Locale[]): string[] {
  const out = parts.flatMap(({ key, data }) => {
    if (data === null) return [];
    switch (parseSitePartKey(key)?.kind) {
      case "page":
        return pageGaps(key, data as PartData["page"], locales);
      case "list":
        return listGaps(key, data as List, locales);
      case "menu":
        return (data as Menu).items.length === 0 ? [`${key}: no links`] : [];
      case "texts":
        return textsGaps(key, data as PartData["texts"], locales);
      default:
        return [];
    }
  });
  return out.slice(0, EMPTY_MAX);
}
