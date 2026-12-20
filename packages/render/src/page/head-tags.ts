import type { HeadTag } from "@pagewell/schemas";
import { type Html, html } from "../internal/html.js";

/**
 * The plugins' <head> tags (ADR 0038). Core checked each against the allow-list; here every value is
 * an escaped attribute value and only the attribute names of the allow-list are written.
 */
function tagHtml(tag: HeadTag): Html {
  if (tag.kind === "meta") return html`<meta name="${tag.name}" content="${tag.content}">`;
  if (tag.kind === "link") return html`<link rel="${tag.rel}" href="${tag.href}">`;
  const data = Object.entries(tag.data ?? {}).map(([name, value]) =>
    /^data-[a-z][a-z0-9-]*$/.test(name) ? html` ${name}="${value}"` : html``,
  );
  return html`<script src="${tag.src}"${tag.async ? html` async` : html``}${tag.defer ? html` defer` : html``}${data}></script>`;
}

export const headTagsHtml = (tags: readonly HeadTag[] = []): Html => html`${tags.map(tagHtml)}`;
