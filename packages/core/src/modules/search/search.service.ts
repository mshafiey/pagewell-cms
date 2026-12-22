import { localeOfText } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import type { ItemFilter } from "../items/items.public.js";
import { indexBodies, type RawHit, searchRows } from "./search.repo.js";
import {
  buildMatchQuery,
  MARK_END,
  MARK_START,
  markInText,
  markToHtml,
  queryTokens,
  queryWords,
  visibleText,
} from "./search.text.js";

const ZWNJ = "\u200c";
const MAX_OFFSET = 500;
const MAX_LIMIT = 50;

export type SearchQuery = {
  q: string;
  locale?: Locale;
  limit?: number;
  offset?: number;
  /** Item content types to find too (ADR 0042); none: posts and pages only. */
  itemTypes?: readonly string[];
  /** A type's page filter (ADR 0046): of that type, only the items its page shows are found. */
  itemFilters?: Readonly<Record<string, ItemFilter>>;
};
export type SearchHit = {
  /** The post, page or item id (published content only). */
  id: string;
  type: "post" | "page" | "item";
  /** An item's content type: the server turns it into the address of its page. */
  itemType?: string;
  locale: string;
  slug: string;
  /** The home page: its address is the language root, not its slug. */
  isHome?: true;
  /** HTML-safe: only `<mark>` tags, everything else escaped. */
  title: string;
  snippet: string;
};
export type SearchResult = { items: SearchHit[]; hasMore: boolean };

/** The snippet without hidden index words; the start of the text when nothing else is left. */
function snippetText(snippet: string, head: string): string {
  const seen = visibleText(snippet);
  if (seen.replace(/…/g, "").trim()) return seen;
  const start = visibleText(head);
  return start ? `${start}…` : "";
}

const ZWNJ_IN_MARK = new RegExp(`${MARK_START}[^${MARK_END}]*${ZWNJ}`);

/** True when every search word is marked in the part of the snippet a person sees. */
function allMarked(snippet: string, tokens: readonly string[]): boolean {
  const marked = visibleText(snippet)
    .split(MARK_START)
    .slice(1)
    .map((part) => part.toLowerCase());
  return tokens.every((token) => marked.some((word) => word.startsWith(token.toLowerCase())));
}

/** CPU budget of the public search: at most this many rows get a second look, each in this much text. */
const SECOND_LOOK_ROWS = 10;
const SECOND_LOOK_CHARS = 6000;

/**
 * A search word whose only match is a hidden joined copy is not marked in the snippet. For the
 * first such rows the start of the text is read (one query for all of them) and the words are
 * found in it, ZWNJ or not. A word deeper in a long text keeps the snippet it had.
 */
async function foundInText(db: Deps["db"], rows: readonly RawHit[], tokens: string[], words: string[]) {
  // Only Arabic-script words are written with a ZWNJ: any other search costs no query.
  if (!tokens.some((token) => /\p{scx=Arabic}/u.test(token))) return new Map<number, string>();
  // The index splits a search word with a ZWNJ into two words and marks each part wherever it stands.
  const split = words.some((word) => word.includes(ZWNJ));
  const again = rows.filter((r) => split || !allMarked(r.snippet, tokens)).slice(0, SECOND_LOOK_ROWS);
  const ids = new Map(again.map((r) => [r.rowid, r.entity_id]));
  const bodies = again.length ? await indexBodies(db, [...ids.keys()], SECOND_LOOK_CHARS) : [];
  const found = new Map<number, string>();
  for (const b of bodies) {
    if (ids.get(b.rowid) !== b.entity_id) continue;
    const text = markInText(visibleText(b.body), words);
    // Kept only when it marks a word the index could not: one written with a ZWNJ.
    if (text && ZWNJ_IN_MARK.test(text)) found.set(b.rowid, text);
  }
  return found;
}

/** Text pieces are joined with a space in the index: two in a row are one for a reader. */
const oneSpace = (s: string) => s.replace(/\s+/g, " ");
const clamp = (n: number, min: number, max: number) => Math.min(Math.max(n, min), max);

/**
 * Public search: published content only, ranked, paged. `hasMore` tells if another page exists.
 * Without a locale, the words are normalized for the language whose letters they fit. 1–2 queries.
 */
export async function searchContent(deps: Pick<Deps, "db">, query: SearchQuery): Promise<SearchResult> {
  const locale = query.locale ?? localeOfText(query.q);
  const match = buildMatchQuery(query.q, locale);
  const limit = clamp(query.limit ?? 10, 1, MAX_LIMIT);
  if (!match) return { items: [], hasMore: false };
  const offset = clamp(query.offset ?? 0, 0, MAX_OFFSET);
  const where = { locale: query.locale, itemTypes: query.itemTypes, itemFilters: query.itemFilters };
  const rows = await searchRows(deps.db, match, where, limit + 1, offset);
  const shown = rows.slice(0, limit).filter((r): r is RawHit & { slug: string } => r.slug !== null);
  const found = await foundInText(deps.db, shown, queryTokens(query.q, locale), queryWords(query.q, locale));
  const items = shown.map(
    (r): SearchHit => ({
      id: r.entity_id,
      type: r.entity_type,
      ...(r.item_type && { itemType: r.item_type }),
      locale: r.locale,
      slug: r.slug,
      ...(r.is_home === 1 && { isHome: true as const }),
      title: markToHtml(visibleText(r.title)),
      snippet: markToHtml(oneSpace(found.get(r.rowid) ?? snippetText(r.snippet, r.head))),
    }),
  );
  return { items, hasMore: rows.length > limit };
}
