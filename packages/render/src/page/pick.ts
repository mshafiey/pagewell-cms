import { type Block, mapBlockFields, type RichTextDoc } from "@pagewell/schemas";
import type { MediaRef, RenderContext } from "./types.js";

// Pick mode: every text, photo, button and entry of the preview carries its address in
// `data-r`, so a click tells what it is and where it comes from. The section renderers do not know about it:
// the texts they get carry invisible marks, and `placeMarks` turns these into attributes at the end.
//
//   s:<section>                       a section; then the path `set_section` takes:
//   s:<section>.data.items.2.title    one field, `s:<section>.data.items.2` its entry
//   list:<id>.name   list:<id>.i:<entry>.price
//   menu:<key>.2.0   texts.<key>   look.hours   page:<id>.title   post:<id>.title   category:<id>.name

const START = "\uE000";
const MID = "\uE001";
const END = "\uE002";
const MARKED = /\uE000([\w:.-]+)\uE001([^\uE000-\uE002]*)\uE002/g;
/** The start of a mark, or a single mark character somebody typed. */
const ANY_MARK = /\uE000[\w:.-]+\uE001|[\uE000-\uE002]/g;

/**
 * A stored text can hold these characters too, so every mark starts with a key nobody outside knows: a text cannot
 * pretend to be another part. Made on first use: some hosts give no random numbers while a script loads.
 */
let key = "";
function startMark(): string {
  key ||= `${crypto.randomUUID()}:`;
  return START + key;
}
/** The address in a mark, or undefined for one that is not ours. */
const addressOf = (inMark = "") => (key && inMark.startsWith(key) ? inMark.slice(key.length) : undefined);

/** Runs of text that renderers split a field into: lines, or cells between `|`. Spaces around stay outside. */
const PIECE = /[^\s|](?:[^\n|]*[^\s|])?/g;
/** Tag fields are split by commas too. */
const TAG = /[^\s,،](?:[^,،]*[^\s,،])?/g;

const wrap = (text: string, address: string) => `${startMark()}${address}${MID}${plain(text)}${END}`;
/** The text with its address; unchanged when it has one already (a site text, a post's title). */
export const mark = (text: string, address: string): string =>
  text.includes(startMark()) ? text : plain(text).replace(PIECE, (piece) => wrap(piece, address));

/** `mark`, or for visitors a function that leaves the text as it is. */
export type Mark = typeof mark;

/** The opening hours belong to the whole site, not to the section that shows them. */
export const markHours = (c: RenderContext, text: string) => (c.pick ? mark(text, "look.hours") : text);

/** For code that looks into a text (its first letter, its digits, "is it the same?"): the text without marks. */
export const plain = (text: string): string => text.replace(ANY_MARK, "");

/** A rich text with the address its words get once it is HTML (`markHtml`). */
export type MarkedDoc = RichTextDoc & { address?: string };
export const markHtml = (html: string, address: string): string =>
  html
    .replace(/>([^<>]+)(?=<)/g, (_, text: string) => `>${mark(text, address)}`)
    .replace(/(<img src=")([^"]+)/g, (_, tag: string, url: string) => `${tag}${wrap(url, address)}`);

/** Fields that group entries (tabs, filters): the same word is one part, so all get the first one's address. */
const GROUPS: Partial<Record<Block["type"], readonly string[]>> = {
  walks: ["level"],
  books: ["shelf", "lang"],
};

/** Marks words that group entries: call it once per section. */
export function groupMarker() {
  const first = new Map<string, string>();
  return (text: string, field: string, address: string) =>
    text.replace(TAG, (word) => {
      const key = `${field} ${word}`;
      if (!first.has(key)) first.set(key, address);
      return wrap(word, first.get(key) ?? address);
    });
}

/** Photos are found by id: each use gets its own id here, so its picture can carry its own address. */
export function markPhoto(id: string, address: string, media: Record<string, MediaRef>): string {
  const photo = Object.hasOwn(media, id) ? media[id] : undefined;
  if (!photo) return id;
  media[address] = { ...photo, url: wrap(photo.url, address) };
  return address;
}

export function markBlock(block: Block, c: RenderContext): { block: Block; c: RenderContext } {
  const media = { ...c.media };
  const group = groupMarker();
  const marked = mapBlockFields(block, (value, path, words) => {
    const address = `s:${block.id}.${path}`;
    if (typeof value !== "string") return { ...(value as RichTextDoc), address } satisfies MarkedDoc;
    if (!words) return markPhoto(value, address, media);
    const field = path.slice(path.lastIndexOf(".") + 1);
    return GROUPS[block.type]?.includes(field) ? group(value, field, address) : mark(value, address);
  });
  return { block: marked, c: { ...c, media } };
}

/** An attribute keeps its value only; a picture's address goes on the picture. */
function cleanTag(tag: string): string {
  const photo = addressOf(/^<img [^<>]*src="\uE000([\w:.-]+)\uE001/.exec(tag)?.[1]);
  const clean = plain(tag);
  return photo ? clean.replace("<img", `<img data-r="${photo}"`) : clean;
}

/** One run of text (lines of one field count as one): its address goes on the element when that holds nothing else, else on a small tag around it. */
function cleanText(tag: string, text: string, isWhole: boolean): string {
  const addresses = new Set([...text.matchAll(MARKED)].map((m) => addressOf(m[1])));
  const [address] = addresses;
  const trimmed = text.trim();
  if (isWhole && address && addresses.size === 1 && trimmed.startsWith(START) && trimmed.endsWith(END)) {
    return `${tag} data-r="${address}">${plain(text)}`;
  }
  const parts = text.replace(MARKED, (_, inMark: string, words: string) => {
    const own = addressOf(inMark);
    return own ? `<pw-t data-r="${own}">${words}</pw-t>` : words;
  });
  return `${tag}>${plain(parts)}`;
}

/** The address of the entry (a card, a question, a post) a part belongs to. */
const entryOf = (address: string) => /^(s:.+\.\d+|post:[^.]+|list:[^.]+\.i:[^.]+)\./.exec(address)?.[1];

type FoundEntry = { end: number; entry: string };

/** `end`: where the opening tag of the entry ends. */
function addEntries(html: string, found: FoundEntry[]): string {
  let out = "";
  let from = 0;
  for (const { end, entry } of found.sort((a, b) => a.end - b.end)) {
    out += `${html.slice(from, end)} data-r="${entry}"`;
    from = end;
  }
  return out + html.slice(from);
}

type OpenTag = { end: number; own: boolean; entries: Set<string> };

/** A closed tag whose parts all belong to one entry, and that has no address of its own, gets that entry. */
function closeTag(done: OpenTag | undefined, found: FoundEntry[]): void {
  if (done && !done.own && done.entries.size === 1)
    found.push({ end: done.end, entry: [...done.entries][0] ?? "" });
}

/** Rows, cards and questions whose parts all belong to one entry get the entry's address. */
function placeEntries(html: string): string {
  const open: OpenTag[] = [];
  const found: FoundEntry[] = [];
  for (const m of html.matchAll(/<(\/?)(?:li|details|tr|article)\b[^<>]*>|data-r="([^"]*)"/g)) {
    if (m[1] === "/") {
      closeTag(open.pop(), found);
      continue;
    }
    const own = /data-r="([^"]*)"/.exec(m[0])?.[1];
    const entry = own && entryOf(own);
    if (entry) for (const o of open) o.entries.add(entry);
    if (m[1] === "") open.push({ end: m.index + m[0].length - 1, own: !!own, entries: new Set() });
  }
  return addEntries(html, found);
}

/** The finished page: marks become `data-r` attributes. */
export function placeMarks(html: string): string {
  const tags = html.replace(/<[a-zA-Z][^<>]*\uE000[^<>]*>/g, cleanTag);
  const texts = tags.replace(
    /(<\/?[a-zA-Z][^<>]*)>([^<>]*\uE000[^<>]*)(?=<(\/?))/g,
    (_, tag: string, text: string, slash: string) =>
      cleanText(tag, text, slash === "/" && !tag.startsWith("</") && !tag.includes(" data-r=")),
  );
  return placeEntries(texts);
}
