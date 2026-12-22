import {
  BLOCK_LINE_KEYS,
  type Block,
  BlockSchema,
  type RichTextDoc,
  type SiteDataList,
  type SiteDataPhoto,
  type SiteDataSection,
} from "@pagewell/schemas";
import { linkPlayer } from "../internal/embed-player.js";
import { safeHref } from "../internal/escape.js";
import { renderRichText } from "../rich-text.js";
import type { MediaRef, RenderContext } from "./types.js";
import { UI } from "./words.js";

// A page section as site data: the block's own fields. Rich text becomes
// `<field>Html` (made here, by the server), a photo id gets its `photo`, a list id gets its `list`.
// Red line 3: a field whose name already ends in "Html" is dropped, so no owner or AI text is ever printed raw.
// A theme cannot split a text: a one-per-line field also comes as `<field>Lines`, and the compare table's
// "a | b" cells as `<field>Cells`.

type Split = { lines: ReadonlySet<string>; cells: ReadonlySet<string> };
const NONE: ReadonlySet<string> = new Set();
const CELLS: Partial<Record<string, ReadonlySet<string>>> = { compare: new Set(["columns", "values"]) };
const pieces = (text: string, by: string) =>
  text
    .split(by)
    .map((t) => t.trim())
    .filter(Boolean);

export type SectionSources = {
  media: Readonly<Record<string, MediaRef>>;
  lists: Readonly<Record<string, SiteDataList>>;
  richText: (doc: RichTextDoc) => string;
  /** Plugin data only: the player of a `playerLink`. */
  player?: (link: string) => string;
  /** What a section shows besides its own fields (posts, server-made parts), by section id. */
  more?: ReadonlyMap<string, Record<string, unknown>>;
};

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isRichText = (v: unknown): v is RichTextDoc =>
  isRecord(v) && v.type === "doc" && Array.isArray(v.content);

export const photoOf = (m: MediaRef | undefined): SiteDataPhoto | undefined =>
  m && {
    url: m.url,
    ...(m.srcset && { srcset: m.srcset }),
    ...(m.alt && { alt: m.alt }),
    ...(m.width && { width: m.width }),
    ...(m.height && { height: m.height }),
  };

function value(v: unknown, src: SectionSources, split: Split): unknown {
  if (Array.isArray(v)) return v.map((x) => value(x, src, split));
  return isRecord(v) ? fields(v, src, split) : v;
}

/** What a string field adds besides itself: its lines or cells, the photo of a media id, the player of a link, the list of a list id. */
function extras(k: string, v: string, src: SectionSources, split: Split): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  if (split.lines.has(k)) out[`${k}Lines`] = pieces(v, "\n");
  if (split.cells.has(k)) out[`${k}Cells`] = pieces(v, "|");
  const photo = k === "mediaId" ? photoOf(src.media[v]) : undefined;
  if (photo) out.photo = photo;
  if (k === "playerLink" && src.player) out.playerHtml = src.player(v);
  if (k === "listId" && src.lists[v]) out.list = src.lists[v];
  return out;
}

/**
 * An object's own `alt` next to its `mediaId` is written for this page's language (a section of one
 * translation, or what a plugin view picked for the page), so it wins over the media library's alt.
 */
function ownAlt(data: Record<string, unknown>, out: Record<string, unknown>): void {
  const alt = typeof data.alt === "string" ? data.alt.trim() : "";
  if (alt && isRecord(out.photo)) out.photo = { ...out.photo, alt };
}

function fields(data: Record<string, unknown>, src: SectionSources, split: Split): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(data)) {
    if (k.endsWith("Html")) continue;
    if (isRichText(v)) out[`${k}Html`] = src.richText(v);
    else out[k] = value(v, src, split);
    if (typeof v === "string") Object.assign(out, extras(k, v, src, split));
  }
  ownAlt(data, out);
  return out;
}

const LOAD_KEY = /^(?:src|srcset)$/i;
const LINK_KEY = /^(?:url|href)$/i;
/** What `pw.picture` and `pw.logo` load: made only by the server, from a media id or the brand. */
const PICTURE_KEYS = new Set(["photo", "cover", "brand"]);

/**
 * A theme may put a `url` or `href` field in a link and a `src` in an image. From plugin data a link
 * stays only when it is a site path or an http(s) address, and nothing loads a file: a supplied
 * `photo`, `cover` or `brand` is dropped, and a `photo` is made again from a `mediaId`.
 */
function safeLinks(v: unknown): unknown {
  if (Array.isArray(v)) return v.map(safeLinks);
  if (!isRecord(v)) return v;
  const out: Record<string, unknown> = {};
  for (const [k, x] of Object.entries(v)) {
    if (PICTURE_KEYS.has(k) || LOAD_KEY.test(k) || (LINK_KEY.test(k) && safeHref(x) === null)) continue;
    out[k] = safeLinks(x);
  }
  return out;
}

type PageContext = Pick<RenderContext, "locale" | "media">;

/** Rich text on a page of the site, with players in the page's language. */
export const richTextIn = ({ locale, media }: PageContext) => {
  const { embed } = UI[locale];
  return (doc: RichTextDoc) => renderRichText(doc, { media, embed });
};

/**
 * A plugin item's view data with the same rules as a section's fields, links checked (ADR 0042). A
 * `playerLink` gets its player as `playerHtml` (ADR 0068).
 */
export function itemFields(data: Record<string, unknown>, page: PageContext): Record<string, unknown> {
  const player = (link: string) => linkPlayer(link, UI[page.locale].embed);
  const src = { media: page.media, lists: {}, richText: richTextIn(page), player };
  return fields(safeLinks(data) as Record<string, unknown>, src, { lines: NONE, cells: NONE });
}

/** Most photos one item view loads (one query for all of them). */
const MAX_VIEW_MEDIA = 100;

/** Every `mediaId` in a view's data (photos, rich-text images), so the page loads them in one query. */
export function viewMediaIds(v: unknown, out = new Set<string>()): string[] {
  if (Array.isArray(v)) for (const x of v) viewMediaIds(x, out);
  else if (isRecord(v))
    for (const [k, x] of Object.entries(v)) {
      if (k === "mediaId" && typeof x === "string" && x) out.add(x);
      else viewMediaIds(x, out);
    }
  return [...out].slice(0, MAX_VIEW_MEDIA);
}

/** The sections of a page as data; hidden sections are left out. */
export const sectionsData = (blocks: readonly Block[], src: SectionSources): SiteDataSection[] =>
  blocks
    .filter((b) => !b.hidden)
    .map((b) => {
      const split = { lines: BLOCK_LINE_KEYS.get(b.type) ?? NONE, cells: CELLS[b.type] ?? NONE };
      const own = fields(b.data as Record<string, unknown>, src, split);
      return { ...own, ...src.more?.get(b.id), id: b.id, kind: b.type }; // what the server made wins
    });

/**
 * Mustache looks a field an item lacks up in the data around it: a price without allergens would show the allergen
 * note of the list around it. So each item of a list gets, empty, every field of the records around it that it lacks.
 * Pages only (in place, on data just made); the whole-site data stays without them.
 */
export function withOwnFields(v: unknown, outer: ReadonlySet<string> = new Set()): void {
  if (Array.isArray(v)) {
    for (const item of v) if (isRecord(item)) fillItem(item, outer);
  } else if (isRecord(v)) {
    const keys = new Set([...outer, ...Object.keys(v)]);
    for (const x of Object.values(v)) withOwnFields(x, keys);
  }
}

function fillItem(item: Record<string, unknown>, outer: ReadonlySet<string>): void {
  for (const k of outer) if (!Object.hasOwn(item, k)) item[k] = "";
  withOwnFields(item, outer);
}

/** The fields each kind of section has (its schema), set or not. */
const KIND_KEYS = new Map(
  BlockSchema.options.map((o) => [o.shape.type.value as string, Object.keys(o.shape.data.shape)]),
);

/**
 * A field a section leaves out is still its own: empty, never the site's field of the same name (the contact
 * section's `hours` text without one is not the site's opening hours). Pages only, as `withOwnFields`.
 */
export function withKindFields(section: Record<string, unknown>): void {
  for (const k of KIND_KEYS.get(String(section.kind)) ?? []) if (!Object.hasOwn(section, k)) section[k] = "";
}
