import { type Block, BlockEnvelopeSchema, BlockSchema, type RichTextNode } from "@pagewell/schemas";
import { checkPluginBlock, pluginBlock } from "../../blocks/plugin-blocks.js";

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
 * A plugin's block that passes its schema. Typed as a core block for the renderer, which reads a
 * section's fields by name only; no code narrows on a plugin's kind, so the cast cannot mislead it.
 */
function pluginPageBlock(raw: unknown): Block[] {
  const env = BlockEnvelopeSchema.safeParse(raw);
  const entry = env.success ? pluginBlock(env.data.type) : undefined;
  const data = entry && env.success ? checkPluginBlock(entry, env.data).data : undefined;
  return data ? [data as unknown as Block] : [];
}

/**
 * The blocks of a live page that a visitor sees: they pass the core schema, or their plugin's, and are
 * not hidden. With every photo they show, for one media query. Whether a plugin is on is the theme's
 * part: an off plugin's sections have no template (`themeWithBlocks`). `withHidden`: only for the editor,
 * which shows a hidden section greyed out, so a person can bring it back.
 */
export function pageBlocks(
  raw: readonly unknown[],
  { withHidden = false } = {},
): { blocks: Block[]; mediaIds: string[] } {
  const blocks = raw.flatMap((b) => {
    const parsed = BlockSchema.safeParse(b);
    const found = parsed.success ? [parsed.data] : pluginPageBlock(b);
    return withHidden ? found : found.filter((block) => !block.hidden);
  });
  return { blocks, mediaIds: blocks.flatMap(blockMediaIds) };
}
