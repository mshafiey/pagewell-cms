import { docToMarkdown } from "@pagewell/render";
import { type Block, BlockSchema, type Page, type Post, type ReviewChange } from "@pagewell/schemas";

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

const ID_KEY = /(^id|Id|_id)$/;

/** Every text in a block's data, in order (headings, bodies, item titles): enough to see what a block says. */
function blockLines(value: unknown): Lines {
  if (typeof value === "string") return lines(value);
  if (!value || typeof value !== "object") return [];
  return Object.entries(value).flatMap(([key, v]) => (ID_KEY.test(key) ? [] : blockLines(v)));
}

type PostText = Post["translations"][number];
type PageText = Page["translations"][number];
type PageBlock = PageText["blocks"][number];
type ChartData = Extract<Block, { type: "chart" }>["data"];

/** One line per point, like "May: 12", or "May: Online 12, Shop 5" with two or more series. */
function pointLines({ points, series }: ChartData): Lines {
  const names = lines(series);
  return points.map(({ label, values }) => {
    const named = values.map((v, i) => (values.length > 1 && names[i] ? `${names[i]} ${v}` : `${v}`));
    return `${label}: ${named.join(", ")}`;
  });
}

/** What a section says: its texts, and a chart's numbers beside their labels. */
function sectionLines(block: PageBlock | undefined): Lines {
  if (!block) return [];
  const chart = block.type === "chart" ? BlockSchema.safeParse(block).data : undefined;
  const data = chart?.type === "chart" ? { ...chart.data, points: pointLines(chart.data) } : block.data;
  return [...blockLines(data), ...(block.hidden ? ["hidden"] : [])];
}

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

export const NO_TEXT_CHANGE = "A photo, the layout or another setting changed.";

/** A block without its texts, `hidden` and a chart's points, which the lines show already. */
const settings = (block: PageBlock) =>
  JSON.stringify(
    { ...block, hidden: 0, ...(block.type === "chart" && { data: { ...block.data, points: 0 } }) },
    (key, v) => (typeof v === "string" && !ID_KEY.test(key) ? "" : v),
  );

function pageParts(before: PageText | undefined, after: PageText | undefined): ReviewChange[] {
  const old = new Map((before?.blocks ?? []).map((b) => [b.id, b]));
  const now = new Map((after?.blocks ?? []).map((b) => [b.id, b]));
  const live = [...old.keys()].filter((id) => now.has(id));
  const place = (id: string) => `${live.indexOf(id) + 1}`;
  const next = [...now.keys()].filter((id) => old.has(id));
  return [
    ...part("Title", lines(before?.title), lines(after?.title)),
    // The new version's sections in its order, then the removed ones.
    ...[...new Map([...now, ...old]).keys()].flatMap((id) => {
      const was = old.get(id);
      const is = now.get(id);
      const label = `Section: ${(is ?? was)?.type}`;
      // A block without any text (a divider) still counts as added or removed.
      if (!was) return [{ label, kind: "new" as const, before: [], after: sectionLines(is) }];
      if (!is) return [{ label, kind: "removed" as const, before: sectionLines(was), after: [] }];
      const changed = part(label, sectionLines(was), sectionLines(is));
      if (settings(was) !== settings(is))
        changed.push({ label, kind: "changed", before: [], after: [NO_TEXT_CHANGE] });
      return changed;
    }),
    // Both by the places in the live version, like "1 2 3" and "2 1 3".
    ...part("Order of the sections", live.map(place), next.map(place)),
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

const OTHER = {
  "Cover photo": "coverMediaId",
  Category: "categoryId",
  Tags: "tagIds",
  Featured: "featured",
} as const;

/** What a post changes outside its texts, by name. */
export const postOtherChanges = (before: Post | null, after: Post): string[] =>
  Object.entries(OTHER)
    .filter(([, key]) => String(before?.[key] || "") !== String(after[key] || ""))
    .map(([label]) => label);

/** Languages without a change are left out; `before` null = the item was never live (everything is new). */
export const postChanges = (before: Post | null, after: Post) => perLanguage(before, after, postParts);
export const pageChanges = (before: Page | null, after: Page) => perLanguage(before, after, pageParts);
