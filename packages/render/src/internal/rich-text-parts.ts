import { CALLOUT_KINDS, type RichTextNode } from "@pagewell/schemas";
import { PHOTO_SIZES } from "../page/urls.js";
import { escapeHtml, isPositiveInt, relFor, safeHref, safeMediaUrl } from "./escape.js";

// Fixed markup for the post parts of rich text. All owner text is escaped here.

type Kind = (typeof CALLOUT_KINDS)[number];

/** Words of the post parts, in the page's language. */
export interface PartLabels {
  copy: string;
  copied: string;
  /** Default box titles ("In short", "Recipe", ...) when a callout has none. */
  kinds: Record<Kind, string>;
}

export interface RenderMedia {
  url: string;
  /** From `mediaSrcset`: the stored smaller copies and the original with their widths. */
  srcset?: string;
  width?: number;
  height?: number;
  /** The media library's alt text in the page's language: used when the image node gives none. */
  alt?: string;
}

export type MediaMap = Readonly<Record<string, RenderMedia>> | undefined;

const isKind = (value: unknown): value is Kind => CALLOUT_KINDS.includes(value as Kind);

const isCandidate = (part: string) => {
  const [url, width, extra] = part.split(" ");
  return !extra && !!url && safeMediaUrl(url) !== null && /^[1-9]\d{0,4}w$/.test(width ?? "");
};

/** `srcset` and `sizes` when copies were sent; one unsafe candidate drops them all (plain `src` stays). */
export function srcsetAttrs(media: RenderMedia): string {
  const { srcset } = media;
  if (!srcset?.split(", ").every(isCandidate)) return "";
  return ` srcset="${escapeHtml(srcset)}" sizes="${PHOTO_SIZES}"`;
}

/** `width` and `height` only when both are real sizes, so the page does not jump while it loads. */
export function sizeAttrs(media: RenderMedia): string {
  return isPositiveInt(media.width) && isPositiveInt(media.height)
    ? ` width="${media.width}" height="${media.height}"`
    : "";
}

/** A titled box: "in short", recipe, facts, or one half of a good/bad pair. */
export function renderCallout(node: RichTextNode, inner: string, labels?: PartLabels): string {
  const kind = isKind(node.attrs?.kind) ? node.attrs.kind : "info";
  const title = node.attrs?.title || labels?.kinds[kind] || "";
  const head = title ? `<p class="co-t">${escapeHtml(title)}</p>` : "";
  return `<aside class="co co-${kind}" dir="auto">${head}${inner}</aside>`;
}

/** Two boxes side by side (good / bad); on a phone they stack. */
export function renderPair(inner: string): string {
  return `<div class="co-pair">${inner}</div>`;
}

/** A product card: photo, name, price and a link to the product. */
export function renderProduct(node: RichTextNode, media: MediaMap): string {
  const a = node.attrs ?? {};
  const m = a.mediaId ? media?.[a.mediaId] : undefined;
  const url = m ? safeMediaUrl(m.url) : null;
  const pic =
    m && url
      ? `<img src="${escapeHtml(url)}"${srcsetAttrs(m)} alt=""${sizeAttrs(m)} loading="lazy" decoding="async">`
      : "";
  const name = escapeHtml(a.title ?? "");
  const href = safeHref(a.href);
  const title = href ? `<a href="${escapeHtml(href)}"${relFor(href)}>${name}</a>` : name;
  const price = a.price ? `<b class="pc-p">${escapeHtml(a.price)}</b>` : "";
  return `<div class="pcard">${pic}<div><p class="pc-n">${title}</p>${price}</div></div>`;
}

/** A stage that opens and closes (`details`), with its title as the summary. */
export function renderDetails(node: RichTextNode, inner: string): string {
  const open = node.attrs?.open ? " open" : "";
  const summary = `<summary dir="auto">${escapeHtml(node.attrs?.title ?? "")}</summary>`;
  return `<details class="stage"${open}>${summary}${inner}</details>`;
}
