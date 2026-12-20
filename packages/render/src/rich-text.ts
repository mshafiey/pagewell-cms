import { embedPlayer, type RichTextDoc, type RichTextNode } from "@pagewell/schemas";
import { type EmbedLabels, renderPlayer } from "./internal/embed-player.js";
import { escapeHtml, relFor, safeHref, safeMediaUrl } from "./internal/escape.js";
import {
  type MediaMap,
  type PartLabels,
  renderCallout,
  renderDetails,
  renderPair,
  renderProduct,
  sizeAttrs,
  srcsetAttrs,
} from "./internal/rich-text-parts.js";

export type { EmbedLabels } from "./internal/embed-player.js";
export type { PartLabels, RenderMedia } from "./internal/rich-text-parts.js";

type Mark = NonNullable<RichTextNode["marks"]>[number];

export interface RenderOptions {
  /** Resolved media by id. A missing id renders nothing (deleted media). */
  media?: MediaMap;
  /** Prefix for heading ids (default `h-`, avoids DOM clobbering of window names). */
  idPrefix?: string;
  /** Collects headings (for a table of contents). */
  onHeading?: (heading: { id: string; level: number; text: string }) => void;
  /** Words of the post parts in the page's language; without them, code blocks get no Copy button. */
  labels?: PartLabels;
  /** Words of a player from another site; without them an embed is a plain link. */
  embed?: EmbedLabels;
}

interface Ctx {
  options: RenderOptions;
  usedIds: Map<string, number>;
}

const SIMPLE_TAGS: Record<string, string> = {
  bold: "strong",
  italic: "em",
  underline: "u",
  strike: "s",
  code: "code",
};

function renderMark(mark: Mark, inner: string): string {
  if (mark.type === "link") {
    const href = safeHref(mark.attrs.href);
    return href ? `<a href="${escapeHtml(href)}"${relFor(href)}>${inner}</a>` : inner;
  }
  const tag = Object.hasOwn(SIMPLE_TAGS, mark.type) ? SIMPLE_TAGS[mark.type] : undefined;
  return tag ? `<${tag}>${inner}</${tag}>` : inner;
}

function textOf(node: RichTextNode): string {
  if (node.type === "text") return node.text ?? "";
  return (node.content ?? []).map(textOf).join("");
}

/** A readable id in any script (ZWNJ kept), unique in the document. */
function headingId(text: string, used: Map<string, number>, prefix: string): string {
  const base = text
    .normalize("NFKC")
    .trim()
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\u200c]+/gu, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 60);
  const root = `${prefix}${base || "section"}`;
  const count = used.get(root) ?? 0;
  used.set(root, count + 1);
  return count === 0 ? root : `${root}-${count + 1}`;
}

function renderChildren(node: RichTextNode, ctx: Ctx): string {
  return (node.content ?? []).map((child) => renderNode(child, ctx)).join("");
}

function renderImage(node: RichTextNode, ctx: Ctx): string {
  const mediaId = node.attrs?.mediaId;
  const media = mediaId ? ctx.options.media?.[mediaId] : undefined;
  const url = media ? safeMediaUrl(media.url) : null;
  if (!media || !url) return "";
  // The post's own alt is written in the post's language, so it wins over the library's.
  const alt = escapeHtml(node.attrs?.alt?.trim() || media.alt || "");
  return `<img src="${escapeHtml(url)}"${srcsetAttrs(media)} alt="${alt}"${sizeAttrs(media)} loading="lazy" decoding="async">`;
}

/** The allow-list in `@pagewell/schemas` decides what plays; an unknown service or id renders nothing. */
function renderEmbed(node: RichTextNode, ctx: Ctx): string {
  const player = embedPlayer(node.attrs?.provider, node.attrs?.embedId);
  return player ? renderPlayer(player, ctx.options.embed) : "";
}

function renderHeading(node: RichTextNode, ctx: Ctx): string {
  const raw = node.attrs?.level;
  const level = Number.isInteger(raw) ? Math.min(Math.max(raw as number, 1), 6) : 2;
  const text = textOf(node);
  const id = headingId(text, ctx.usedIds, ctx.options.idPrefix ?? "h-");
  ctx.options.onHeading?.({ id, level, text });
  return `<h${level} id="${escapeHtml(id)}" dir="auto">${renderChildren(node, ctx)}</h${level}>`;
}

function renderText(node: RichTextNode): string {
  const marks = node.marks ?? [];
  return marks.reduce((inner, mark) => renderMark(mark, inner), escapeHtml(node.text ?? ""));
}

function renderList(node: RichTextNode, ctx: Ctx): string {
  if (node.type === "bulletList") return `<ul>${renderChildren(node, ctx)}</ul>`;
  const start = node.attrs?.start;
  const from = Number.isInteger(start) && start !== 1 ? ` start="${start}"` : "";
  if (!node.attrs?.checks) return `<ol${from}>${renderChildren(node, ctx)}</ol>`;
  // Steps to tick off: a real checkbox per step (not saved), no script.
  const items = (node.content ?? [])
    .filter((li) => li.type === "listItem")
    .map((li) => `<li><label><input type="checkbox"><span>${renderChildren(li, ctx)}</span></label></li>`);
  return `<ol class="ticks"${from}>${items.join("")}</ol>`;
}

function renderCode(node: RichTextNode, ctx: Ctx): string {
  const language = node.attrs?.language;
  const cls = language && /^[a-z0-9+#-]+$/.test(language) ? ` class="language-${language}"` : "";
  const pre = `<pre dir="ltr"><code${cls}>${escapeHtml(textOf(node))}</code></pre>`;
  const l = ctx.options.labels;
  if (!l) return pre;
  // The site script shows the button and copies the code next to it; without script it stays hidden.
  const copy = `<button type="button" class="copy" data-pw-copy="" data-done="${escapeHtml(l.copied)}" hidden>${escapeHtml(l.copy)}</button>`;
  return `<div class="code">${copy}${pre}</div>`;
}

type NodeRenderer = (node: RichTextNode, ctx: Ctx) => string;

const RENDERERS: Record<string, NodeRenderer> = {
  text: renderText,
  paragraph: (n, c) => `<p dir="auto">${renderChildren(n, c)}</p>`,
  heading: renderHeading,
  bulletList: renderList,
  orderedList: renderList,
  listItem: (n, c) => `<li>${renderChildren(n, c)}</li>`,
  blockquote: (n, c) => `<blockquote dir="auto">${renderChildren(n, c)}</blockquote>`,
  codeBlock: renderCode,
  hardBreak: () => "<br>",
  horizontalRule: () => "<hr>",
  image: renderImage,
  embed: renderEmbed,
  callout: (n, c) => renderCallout(n, renderChildren(n, c), c.options.labels),
  pair: (n, c) => renderPair(renderChildren(n, c)),
  product: (n, c) => renderProduct(n, c.options.media),
  details: (n, c) => renderDetails(n, renderChildren(n, c)),
};

function renderNode(node: RichTextNode, ctx: Ctx): string {
  const render = Object.hasOwn(RENDERERS, node.type) ? RENDERERS[node.type] : undefined;
  return render ? render(node, ctx) : "";
}

/** Rich text JSON → safe HTML. Every unknown node, mark or attribute is dropped; all text is escaped. */
export function renderRichText(doc: RichTextDoc, options: RenderOptions = {}): string {
  if (doc?.type !== "doc" || !Array.isArray(doc.content)) return "";
  const ctx: Ctx = { options, usedIds: new Map() };
  return doc.content.map((node) => renderNode(node, ctx)).join("");
}
