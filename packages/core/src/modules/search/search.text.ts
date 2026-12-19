import { normalizeText } from "@pagewell/i18n";
import type { Locale } from "@pagewell/schemas";

const ZWNJ = "\u200c";
// Ids, links and option values of blocks: a snippet must never end in a value like `end`.
const OPTION_KEYS = ["imageSide", "icon", "layout", "background"];
const SKIP_KEYS = new Set([
  "id",
  "mediaId",
  "listId",
  "href",
  "url",
  "type",
  "level",
  "language",
  ...OPTION_KEYS,
]);

/** Collects text from rich-text JSON or block data: every `text` leaf, and string values except ids, links and options. */
export function collectText(node: unknown, out: string[] = [], key?: string): string[] {
  if (typeof node === "string") {
    if (!key || !SKIP_KEYS.has(key)) out.push(node);
  } else if (Array.isArray(node)) {
    for (const item of node) collectText(item, out, key);
  } else if (node && typeof node === "object") {
    for (const [k, v] of Object.entries(node)) collectText(v, out, k);
  }
  return out;
}

/**
 * Stands before every joined copy `indexText` adds, so a reader can cut them off. A control
 * character: `stripControls` removes them from stored text, so only `indexText` puts them there.
 */
export const COPY_MARK = "\u0003";
/** Stands after every joined copy, so a snippet window that begins inside a copy can be told apart. */
export const COPY_END = "\u0004";

/** Removes C0 control characters below tab (they would clash with the highlight markers). */
const stripControls = (s: string) =>
  Array.from(s)
    .filter((c) => c.charCodeAt(0) > 8)
    .join("");

/**
 * Text as stored in the index: normalized. The FTS5 tokenizer splits words at a ZWNJ, so each
 * word that has one also gets its joined spelling, and a search without the ZWNJ finds it too.
 */
export function indexText(text: string, locale: Locale): string {
  const normalized = stripControls(normalizeText(text, locale));
  const withZwnj = normalized.split(/\s+/).filter((w) => w.includes(ZWNJ));
  return withZwnj.length
    ? `${normalized} ${withZwnj.map((w) => `${COPY_MARK} ${w.replaceAll(ZWNJ, "")} ${COPY_END}`).join(" ")}`
    : normalized;
}

/**
 * What a person may see of an indexed text or of a snippet window of it. The copies are the tail
 * of the text, so a window that begins inside a copy (an end mark comes first) loses that start,
 * and everything from the first copy on is cut. Empty when the window held only copies.
 */
export function visibleText(indexed: string): string {
  const end = indexed.indexOf(COPY_END);
  const start = indexed.indexOf(COPY_MARK);
  const text = end >= 0 && (start < 0 || end < start) ? indexed.slice(end + 1) : indexed;
  const at = text.indexOf(COPY_MARK);
  return (at < 0 ? text : text.slice(0, at)).trim();
}

const MAX_TOKENS = 8;

/** The words of a search, normalized like the index. */
export const queryTokens = (q: string, locale: Locale): string[] =>
  normalizeText(q, locale)
    .split(/[^\p{L}\p{N}\p{M}]+/u)
    .filter(Boolean)
    .slice(0, MAX_TOKENS);

/**
 * The words of a search as a person wrote them: a ZWNJ stays inside its word, where the index
 * (and `queryTokens`) would make two words of it. For marking, never for the query.
 */
export const queryWords = (q: string, locale: Locale): string[] =>
  normalizeText(q, locale)
    .split(new RegExp(`[^\\p{L}\\p{N}\\p{M}${ZWNJ}]+`, "u"))
    .map((word) => word.replaceAll(ZWNJ, " ").trim().replaceAll(" ", ZWNJ))
    .filter(Boolean)
    .slice(0, MAX_TOKENS);

/** Safe FTS5 query from user input: every word quoted (no operators), all required, the last one a prefix. */
export function buildMatchQuery(q: string, locale: Locale): string | null {
  const tokens = queryTokens(q, locale);
  if (tokens.length === 0) return null;
  return tokens.map((t, i) => `"${t}"${i === tokens.length - 1 && t.length >= 2 ? "*" : ""}`).join(" ");
}

const escapeHtml = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export const MARK_START = "\u0001";
export const MARK_END = "\u0002";

const MARKS_AFTER_END = new RegExp(`${MARK_END}(\\p{M}+)`, "gu");
/** The index marks a word with a ZWNJ as two words: for a reader it is one. */
const MARKS_AT_ZWNJ = new RegExp(`${MARK_END}${ZWNJ}${MARK_START}`, "g");

/**
 * Turns FTS5 highlight markers into `<mark>`; all other text is HTML-escaped. A mark ends after
 * the combining marks of its last letter (the tokenizer ends a word before such a sign).
 */
export function markToHtml(text: string): string {
  const whole = text.replace(MARKS_AT_ZWNJ, ZWNJ).replace(MARKS_AFTER_END, `$1${MARK_END}`);
  return escapeHtml(whole).replaceAll(MARK_START, "<mark>").replaceAll(MARK_END, "</mark>");
}

const WORD = String.raw`[\p{L}\p{N}\p{M}${ZWNJ}]`;
/** Characters of the text shown before and after the found word. */
const BEFORE = 80;
const AFTER = 140;
/** How far past `AFTER` the window may run to end at a space. */
const WORD_ROOM = 40;

/** One search word as a pattern that allows a ZWNJ between any two letters. */
const zwnjPattern = (word: string) =>
  Array.from(word.replaceAll(ZWNJ, ""), (c) => c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")).join(`${ZWNJ}?`);

/**
 * The words of a search found in the real text, a ZWNJ allowed between any two letters. Answers
 * a window of the text around the first one, with every found word between the highlight
 * markers; undefined when none is there. Whole words only; the last search word may be the start
 * of a longer word, like the prefix of the query.
 */
export function markInText(text: string, words: string[]): string | undefined {
  const forms = words.map(zwnjPattern);
  const last = forms.pop();
  if (!last) return undefined;
  const whole = forms.length ? `(?:${forms.join("|")})(?!${WORD})|` : "";
  const found = new RegExp(`(?<!${WORD})(?:${whole}${last}${WORD}*)`, "gu");
  const first = found.exec(text);
  if (!first) return undefined;
  // Whole words only: the window grows to the next space on each side. With no space near
  // (one very long word) it cuts inside the word, so it never grows past its size.
  const space = text.indexOf(" ", first.index - BEFORE);
  const before = space >= 0 && space < first.index ? space + 1 : first.index - BEFORE;
  const from = first.index <= BEFORE ? 0 : before;
  const stop = text.indexOf(" ", first.index + AFTER);
  const to = Math.min(stop < 0 ? text.length : stop, first.index + AFTER + WORD_ROOM);
  const shown = text.slice(from, to).replace(found, (word) => `${MARK_START}${word}${MARK_END}`);
  return `${from > 0 ? "…" : ""}${shown}${to < text.length ? "…" : ""}`;
}
