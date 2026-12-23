import { type Block, BlockSchema, isListBlock, type ListBlock } from "@pagewell/schemas";
import { html, raw, toHtml } from "../internal/html.js";
import type { EachItem } from "../theme-engine.js";
import { type MarkedDoc, mark, markBlock, markHtml } from "./pick.js";
import { richTextIn } from "./sections.js";
import type { MediaRef, RenderContext } from "./types.js";

// The editor's preview of a themed page: every part has its address, so click-to-edit works whoever
// wrote the theme. Words are marked in the data; the engine hands each section's HTML to
// `sectionWrapper`, which adds the section's frame and the "+ Add section" buttons.

/**
 * A page in the editor's preview: every section (hidden ones too) with its words marked, each photo use with its own
 * address in `media`, rich text that keeps its words' addresses, and the title with its address.
 */
export function pickedPage(page: { id: string; title: string; blocks: readonly Block[] }, c: RenderContext) {
  let media: Record<string, MediaRef> = { ...c.media };
  const blocks = page.blocks.map((b) => {
    const one = markBlock(b, { ...c, media });
    media = one.c.media;
    // The editor shows hidden sections too (marked by `sectionWrapper`): its data keeps them.
    const { hidden: _, ...block } = one.block;
    return block as Block;
  });
  const richText = (doc: MarkedDoc) => {
    const body = richTextIn({ ...c, media })(doc);
    return doc.address ? markHtml(body, doc.address) : body;
  };
  return { blocks, media, richText, title: mark(page.title, `page:${page.id}.title`) };
}

const add = (after: string) =>
  toHtml(html`<button type="button" class="pw-add" data-add="${after}">+ Add section</button>`);

/** The sections the owner hid: the preview still draws them, greyed out. */
export const hiddenIds = (blocks: readonly Block[]) =>
  new Set(blocks.filter((b) => b.hidden).map((b) => b.id));

/**
 * Wraps each section of `sections` (that very list, never another one the theme repeats) with its id.
 * `extras`: what the editor adds under a section (`editorExtras`).
 */
export const sectionWrapper =
  (
    sections: readonly { id: string }[],
    hidden: ReadonlySet<string>,
    extras: ReadonlyMap<string, string> = new Map(),
  ): EachItem =>
  (item, out, index, list) => {
    if (list !== sections) return out;
    const { id } = item as { id: string };
    const cls = hidden.has(id) ? "pw-b pw-hid" : "pw-b";
    const more = extras.get(id) ?? "";
    const frame = toHtml(
      html`<div class="${cls}" data-id="${id}" data-r="s:${id}">${raw(out)}${raw(more)}</div>`,
    );
    return `${index === 0 ? add("") : ""}${frame}${add(id)}`;
  };

/** A page without sections still gets its first "+ Add section" button: large, where the sections will be. */
export function withFirstAdd(page: string): string {
  const first = add("").replace('class="pw-add"', 'class="pw-add pw-first"');
  const main = /<main\b[^<>]*>/.exec(page)?.[0] ?? "<body>";
  return page.replace(main, () => `${main}${first}`);
}

/** The kinds of section that hold one photo of their own (`mediaId`). */
const WITH_PHOTO = new Set(
  BlockSchema.options.filter((o) => "mediaId" in o.shape.data.shape).map((o) => o.shape.type.value as string),
);

/**
 * What the editor adds under a section, never for visitors: why a list section shows nothing
 * (its list gone, off, empty or of another kind), and the dashed place to tap for a photo not chosen yet.
 */
export const editorExtras = (blocks: readonly Block[], c: RenderContext): Map<string, string> =>
  new Map(
    blocks.flatMap((b) => {
      const note = isListBlock(b) ? noteFor(b, c) : undefined;
      const id = (b.data as { mediaId?: string }).mediaId;
      const noPhoto = WITH_PHOTO.has(b.type) && !(id && c.media[id]);
      const out = html`${note ? html`<p class="pw-note">${note}</p>` : ""}${noPhoto ? html`<figure class="pw-noph" data-r="s:${b.id}.data.mediaId">Tap to choose a photo</figure>` : ""}`;
      const text = toHtml(out);
      return text ? [[b.id, text] as const] : [];
    }),
  );

/** What the editor says when there is nothing to draw (admin English). */
export function noteFor(b: ListBlock, { lists }: RenderContext): string | undefined {
  if (!lists) return "This section shows a list.";
  const list = lists[b.data.listId];
  if (!list) return "This section has no list on the website. Visitors don’t see it.";
  if (b.type !== `list-${list.type}`)
    return `“${list.name}” is another kind of list. Visitors don’t see this section.`;
  if (list.off) return `“${list.name}” is turned off. Visitors don’t see it.`;
  return list.entries.length ? undefined : `“${list.name}” is still empty. Visitors don’t see it.`;
}
