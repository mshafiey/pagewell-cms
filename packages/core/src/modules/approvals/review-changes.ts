import { docToMarkdown } from "@pagewell/render";
import type { Page, Post, ReviewChange } from "@pagewell/schemas";

// What a waiting post or page changes against the version that was live (or "new"). Plain text lines only:
// the reviewer reads them, nothing is rendered as HTML.

type Lines = string[];
const lines = (text: string | null | undefined): Lines =>
  (text ?? "")
    .split("\n")
    .map((l) => l.trim())
    .filter(Boolean);
const same = (a: Lines, b: Lines) => a.length === b.length && a.every((x, i) => x === b[i]);

function part(label: string, before: Lines, after: Lines): ReviewChange[] {
  if (same(before, after)) return [];
  const kind = before.length === 0 ? "new" : after.length === 0 ? "removed" : "changed";
  return [{ label, kind, before, after }];
}

/** Every text in a block's data, in order (headings, bodies, item titles): enough to see what a block says. */
function blockLines(value: unknown): Lines {
  if (typeof value === "string") return lines(value);
  if (Array.isArray(value)) return value.flatMap(blockLines);
  if (value && typeof value === "object") {
    return Object.entries(value).flatMap(([key, v]) => (/(^id|Id|_id)$/.test(key) ? [] : blockLines(v)));
  }
  return [];
}

type PostText = Post["translations"][number];
type PageText = Page["translations"][number];

/** The address and what Google shows: an approve must never change them unseen. */
function findParts(before: PostText | PageText | undefined, after: PostText | PageText | undefined) {
  return [
    ...part("Address (slug)", lines(before?.slug), lines(after?.slug)),
    ...part("Google title", lines(before?.seoTitle), lines(after?.seoTitle)),
    ...part("Google description", lines(before?.seoDescription), lines(after?.seoDescription)),
  ];
}

function postParts(before: PostText | undefined, after: PostText | undefined): ReviewChange[] {
  const body = (t: PostText | undefined) => (t ? lines(docToMarkdown(t.body).markdown) : []);
  return [
    ...part("Title", lines(before?.title), lines(after?.title)),
    ...part("Summary", lines(before?.summary), lines(after?.summary)),
    ...part("Text", body(before), body(after)),
    ...findParts(before, after),
  ];
}

/** Shown when a block changed in something that is not text (a photo, the layout, a number, hidden). */
export const NO_TEXT_CHANGE =
  "A photo, the layout or another setting changed (no text). Open it in the editor.";

function pageParts(before: PageText | undefined, after: PageText | undefined): ReviewChange[] {
  const old = new Map((before?.blocks ?? []).map((b) => [b.id, b]));
  const now = new Map((after?.blocks ?? []).map((b) => [b.id, b]));
  const blocks = [...(after?.blocks ?? []), ...(before?.blocks ?? []).filter((b) => !now.has(b.id))];
  return [
    ...part("Title", lines(before?.title), lines(after?.title)),
    ...blocks.flatMap((b) => {
      const was = old.get(b.id);
      const is = now.get(b.id);
      const label = `Section: ${b.type}`;
      const text = (x: typeof b | undefined) =>
        x ? [...blockLines(x.data), ...(x.hidden ? ["hidden"] : [])] : [];
      // A block without any text (a divider) still counts as added or removed.
      if (!was) return [{ label, kind: "new" as const, before: [], after: text(is) }];
      if (!is) return [{ label, kind: "removed" as const, before: text(was), after: [] }];
      const changed = part(label, text(was), text(is));
      if (changed.length || JSON.stringify(was) === JSON.stringify(is)) return changed;
      return [{ label, kind: "changed" as const, before: [], after: [NO_TEXT_CHANGE] }];
    }),
    ...findParts(before, after),
  ];
}

type Entry = { translations: { locale: string }[] };

function perLanguage<T extends Entry>(
  before: T | null,
  after: T,
  parts: (
    b: T["translations"][number] | undefined,
    a: T["translations"][number] | undefined,
  ) => ReviewChange[],
) {
  const locales = [...new Set([...after.translations, ...(before?.translations ?? [])].map((t) => t.locale))];
  const find = (entry: T | null, locale: string) => entry?.translations.find((t) => t.locale === locale);
  return locales
    .map((locale) => ({ locale, changes: parts(find(before, locale), find(after, locale)) }))
    .filter((l) => l.changes.length > 0);
}

/** What a post changes outside its texts; the reviewer is told to open the editor for these. */
export function postOtherChanges(before: Post | null, after: Post): string[] {
  const differs = (a: unknown, b: unknown) => JSON.stringify(a ?? null) !== JSON.stringify(b ?? null);
  return [
    differs(before?.coverMediaId, after.coverMediaId) ? "Cover photo" : null,
    differs(before?.categoryId, after.categoryId) ? "Category" : null,
    differs(before?.tagIds ?? [], after.tagIds) ? "Tags" : null,
  ].filter((label): label is string => label !== null);
}

/** Languages without a change are left out; `before` null = the item was never live (everything is new). */
export const postChanges = (before: Post | null, after: Post) => perLanguage(before, after, postParts);
export const pageChanges = (before: Page | null, after: Page) => perLanguage(before, after, pageParts);
