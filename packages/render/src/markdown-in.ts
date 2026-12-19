import { embedFromLink, IdSchema, type RichTextDoc, type RichTextNode } from "@pagewell/schemas";
import { type InlineCtx, LINK_ADDRESS, parseInline } from "./internal/markdown-inline.js";

// Markdown → rich text JSON (`RichTextDocSchema`). Headings, paragraphs, lists (nested by indent), quotes,
// images by media id (`![alt](media:<id>)` on its own line), horizontal rules and fenced code. Anything else
// (tables, HTML) is kept as plain text with a warning, never an error. The caller still checks the schema.
export type MarkdownResult = { doc: RichTextDoc; warnings: string[] };

const HEADING = /^(#{1,6})[ \t]+(.*)$/;
const RULE = /^ {0,3}([-*_])(?:\s*\1){2,}\s*$/;
const FENCE = /^ {0,3}(```|~~~)\s*([a-z0-9+#-]*)/;
const QUOTE = /^ {0,3}> ?(.*)$/;
const ITEM = /^( *)([-*+]|\d{1,9}[.)])\s+(.*)$/;
const IMAGE = /^!\[([^\]]*)\]\(([^)\s]+)\)\s*$/;
const TABLE = /^\s*\|.*\|\s*$/;
/** Not `<scheme:address>`: that is a link, or a link address that is not allowed. */
const HTML = /<(?![a-z][a-z0-9+.-]{1,31}:[^\s<>]{1,2000}>)\/?[a-zA-Z][^<>\n]{0,200}>/i;

type Lines = { list: string[]; at: number; depth: number };
/** Lists and quotes inside each other: deeper is plain text (the schema allows depth 12, a list level costs 2). */
const MAX_NEST = 4;
type Parser = (lines: Lines, ctx: InlineCtx) => RichTextNode | undefined;

const blank = (line: string | undefined) => line === undefined || line.trim() === "";
const indentOf = (line: string) => line.length - line.trimStart().length;

const heading: Parser = (l, ctx) => {
  const m = HEADING.exec(l.list[l.at] ?? "");
  if (!m) return undefined;
  l.at++;
  const level = (m[1] ?? "#").length;
  return {
    type: "heading",
    attrs: { level },
    content: parseInline([withoutClosingHashes(m[2] ?? "")], ctx),
  };
};

/** "Title ##" → "Title", but "C#" stays. No regex: a long line of spaces or "#" must stay linear. */
function withoutClosingHashes(text: string): string {
  const t = text.trimEnd();
  let j = t.length;
  while (j > 0 && t[j - 1] === "#") j--;
  return j < t.length && (j === 0 || t[j - 1] === " " || t[j - 1] === "\t") ? t.slice(0, j).trimEnd() : t;
}

/** The inside of a quote or list item; past MAX_NEST levels it is kept as one plain paragraph. */
function nested(l: Lines, list: string[], ctx: InlineCtx): RichTextNode[] {
  if (l.depth >= MAX_NEST) {
    ctx.warn(`Lists and quotes nest at most ${MAX_NEST} deep; deeper lines were kept as plain text`);
    return [{ type: "paragraph", content: parseInline(list.map((s) => s.trim()).filter(Boolean), ctx) }];
  }
  return blocks({ list, at: 0, depth: l.depth + 1 }, ctx);
}

const rule: Parser = (l) => {
  if (!RULE.test(l.list[l.at] ?? "")) return undefined;
  l.at++;
  return { type: "horizontalRule" };
};

const fence: Parser = (l, ctx) => {
  const m = FENCE.exec(l.list[l.at] ?? "");
  if (!m) return undefined;
  const body: string[] = [];
  for (l.at++; l.at < l.list.length && !(l.list[l.at] ?? "").trimStart().startsWith(m[1] ?? "```"); l.at++) {
    body.push(l.list[l.at] ?? "");
  }
  if (l.at >= l.list.length) ctx.warn("A code block was not closed with ```; it runs to the end");
  l.at++;
  const code = body.join("\n");
  return {
    type: "codeBlock",
    attrs: { language: m[2] || null },
    content: code ? [{ type: "text", text: code }] : [],
  };
};

const image: Parser = (l, ctx) => {
  const m = IMAGE.exec((l.list[l.at] ?? "").trim());
  if (!m) return undefined;
  l.at++;
  const mediaId = (m[2] ?? "").replace(/^media:/, "");
  if (!m[2]?.startsWith("media:") || !IdSchema.safeParse(mediaId).success) {
    ctx.warn("An image needs the media id of an uploaded photo: ![alt](media:<id>). It was left out");
    return undefined;
  }
  const alt = (m[1] ?? "").slice(0, 250);
  return { type: "image", attrs: alt ? { mediaId, alt } : { mediaId } };
};

/** A link to an allowed service, alone in its paragraph, is a player (click to load). */
const embed: Parser = (l) => {
  const line = (l.list[l.at] ?? "").trim();
  if (!/^https?:\/\/\S+$/.test(line) || !blank(l.list[l.at + 1])) return undefined;
  const ref = embedFromLink(line);
  if (!ref) return undefined;
  l.at++;
  return { type: "embed", attrs: ref };
};

const quote: Parser = (l, ctx) => {
  const inner: string[] = [];
  for (
    let m = QUOTE.exec(l.list[l.at] ?? "");
    m && l.at < l.list.length;
    m = QUOTE.exec(l.list[l.at] ?? "")
  ) {
    inner.push(m[1] ?? "");
    l.at++;
  }
  if (!inner.length) return undefined;
  return { type: "blockquote", content: nested(l, inner, ctx) };
};

/** Lines of one item after its first: indented deeper, or blank with more of the item below. */
function itemLines(l: Lines, indent: number, column: number): string[] {
  const out: string[] = [];
  for (; l.at < l.list.length; l.at++) {
    const line = l.list[l.at] ?? "";
    const deeper = (s: string | undefined) => s !== undefined && !blank(s) && indentOf(s) > indent;
    if (!deeper(line) && !(blank(line) && deeper(l.list[l.at + 1]))) break;
    out.push(line.slice(Math.min(indentOf(line), column)));
  }
  return out;
}

/** One item: its text and the lines below it, read as blocks (paragraphs, nested lists, code, quotes). */
function listItem(l: Lines, m: RegExpExecArray, ctx: InlineCtx): RichTextNode {
  const indent = (m[1] ?? "").length;
  const column = indent + (m[2] ?? "").length + 1;
  const content = nested(l, [m[3] ?? "", ...itemLines(l, indent, column)], ctx);
  return { type: "listItem", content: content.length ? content : [{ type: "paragraph", content: [] }] };
}

/** One list (bullets or numbers) at one indent; a blank line between items keeps the list going. */
const list: Parser = (l, ctx) => {
  const first = ITEM.exec(l.list[l.at] ?? "");
  if (!first) return undefined;
  const indent = (first[1] ?? "").length;
  const ordered = /\d/.test(first[2] ?? "");
  const items: RichTextNode[] = [];
  const sameList = (m: RegExpExecArray) =>
    (m[1] ?? "").length === indent && /\d/.test(m[2] ?? "") === ordered;
  for (let m: RegExpExecArray | null = first; m && sameList(m); m = ITEM.exec(l.list[l.at] ?? "")) {
    l.at++;
    items.push(listItem(l, m, ctx));
    if (blank(l.list[l.at]) && ITEM.test(l.list[l.at + 1] ?? "")) l.at++;
  }
  return listNode(ordered, Number.parseInt(first[2] ?? "1", 10), items);
};

function listNode(ordered: boolean, start: number, content: RichTextNode[]): RichTextNode {
  if (!ordered) return { type: "bulletList", content };
  return start === 1 ? { type: "orderedList", content } : { type: "orderedList", attrs: { start }, content };
}

const STARTERS = [HEADING, RULE, FENCE, QUOTE, ITEM, IMAGE];

const paragraph: Parser = (l, ctx) => {
  const lines: string[] = [];
  while (l.at < l.list.length && !blank(l.list[l.at])) {
    const line = l.list[l.at] ?? "";
    if (lines.length && STARTERS.some((re) => re.test(line))) break;
    if (TABLE.test(line)) ctx.warn("Tables are not supported; the table was kept as plain text");
    if (HTML.test(line)) ctx.warn("HTML is not supported; tags were kept as plain text");
    lines.push(line);
    l.at++;
  }
  return lines.length ? { type: "paragraph", content: parseInline(lines, ctx) } : undefined;
};

const PARSERS: Parser[] = [fence, heading, rule, image, embed, quote, list, paragraph];

function blocks(l: Lines, ctx: InlineCtx): RichTextNode[] {
  const out: RichTextNode[] = [];
  while (l.at < l.list.length) {
    if (blank(l.list[l.at])) {
      l.at++;
      continue;
    }
    const before = l.at;
    for (const parse of PARSERS) {
      const node = parse(l, ctx);
      if (node) out.push(node);
      if (l.at !== before) break;
    }
    // A parser may take a line and return nothing (an image without a media id). Never loop on a line.
    if (l.at === before) l.at++;
  }
  return out;
}

export const BRACKET_LINK_WARNING =
  'A link whose address has a "(" that is not closed (or brackets inside brackets) was kept as plain text; write "(" as %28 and ")" as %29';
export const SPACE_LINK_WARNING =
  "A link address cannot have a space: write %20 (link titles are not supported); it was kept as plain text";
/**
 * `](address with a space)` on one line: never a link, so say why. Only for something that looks
 * like an address (https://… or /…): code such as `handlers[i](event, ctx)` must not get this warning.
 */
const SPACE_IN_ADDRESS = /\]\((?:https?:|\/)[^()\s]{0,2000}[ \t][^()\n]{0,2000}\)/i;
/** `]( https://…)`, a space before the address. Same warning. */
const SPACE_BEFORE_ADDRESS = /\]\([ \t]{1,20}(?:https?:|\/)/i;
export const EMPTY_LINK_WARNING = "A link needs a text between [ and ]; it was kept as plain text";
/** `[](https://…)`. Not after "!": an image may have an empty alt. */
const EMPTY_LINK_TEXT = /(?<!!)\[\]\((?:https?:|\/)[^()\s]{0,2000}\)/i;
const WHOLE_LINK = new RegExp(String.raw`\]\(${LINK_ADDRESS}\)`, "g");

/** Markdown text → a rich text doc and the warnings (each said once). */
export function markdownToDoc(markdown: string): MarkdownResult {
  const warnings = new Set<string>();
  const list = markdown.replace(/\r\n?/g, "\n").replace(/\t/g, "    ").split("\n");
  const ctx: InlineCtx = { warn: (w) => warnings.add(w), made: 0 };
  const content = blocks({ list, at: 0, depth: 0 }, ctx);
  // An address with brackets that are not closed pairs is never read as a link (markdown-inline RULES) and
  // stays as plain text. Checked on the raw text without the good links, so a code sample warns too.
  if (/\]\([^()\s]{0,2000}\(/.test(markdown.replace(WHOLE_LINK, ""))) warnings.add(BRACKET_LINK_WARNING);
  if (SPACE_IN_ADDRESS.test(markdown) || SPACE_BEFORE_ADDRESS.test(markdown))
    warnings.add(SPACE_LINK_WARNING);
  if (EMPTY_LINK_TEXT.test(markdown)) warnings.add(EMPTY_LINK_WARNING);
  return { doc: { type: "doc", content }, warnings: [...warnings] };
}
