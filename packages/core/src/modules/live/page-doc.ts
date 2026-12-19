import { type Block, BlockSchema, type RichTextNode } from "@pagewell/schemas";

const mediaIdOf = (item: unknown): string[] =>
  item && typeof item === "object" && "mediaId" in item && typeof item.mediaId === "string" && item.mediaId
    ? [item.mediaId]
    : [];

/** Image ids inside a rich-text body, so a page loads them with the site's photos in one query. */
export function bodyMediaIds(nodes: readonly RichTextNode[] = []): string[] {
  return nodes.flatMap((n) => [...mediaIdOf(n.attrs), ...bodyMediaIds(n.content)]);
}

/** Every photo a block shows: its own, those in any list of it (cards, items, members) and in its rich text. */
function blockMediaIds(block: Block): string[] {
  const d = block.data;
  const inner = Object.values(d).flatMap((v): unknown[] => (Array.isArray(v) ? v : []));
  const body =
    "body" in d && d.body && typeof d.body === "object" && "content" in d.body ? d.body.content : [];
  return [...mediaIdOf(d), ...inner.flatMap(mediaIdOf), ...bodyMediaIds(body as RichTextNode[])];
}

/**
 * The blocks of a live page that a visitor sees: they pass the core schema and are not hidden
 * (plugin blocks are rendered by their plugin). With every photo they show, for one media query.
 */
export function pageBlocks(raw: readonly unknown[]): { blocks: Block[]; mediaIds: string[] } {
  const blocks = raw.flatMap((b) => {
    const parsed = BlockSchema.safeParse(b);
    return parsed.success && !parsed.data.hidden ? [parsed.data] : [];
  });
  return { blocks, mediaIds: blocks.flatMap(blockMediaIds) };
}
