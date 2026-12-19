import type { Page } from "@pagewell/schemas";
// The same "what is text in a block" rule as the search index (no ids, links or option values).
import { collectText } from "../modules/search/search.text.js";

const TEXT_MAX = 30;
/** Enough for 30 characters a person sees, also when each is a flag or a joined emoji. */
const HEAD_MAX = 240;
const graphemes = new Intl.Segmenter(undefined, { granularity: "grapheme" });
/**
 * Cut by what a person sees as one character: a flag (two code points), a family emoji or a letter with
 * marks is never split. Only the first `HEAD_MAX` code units are looked at, so a long text costs
 * the same as a short one.
 */
function cut(text: string): string {
  const chars = Array.from(graphemes.segment(text.slice(0, HEAD_MAX)), (g) => g.segment);
  if (chars.length > TEXT_MAX) return `${chars.slice(0, TEXT_MAX).join("")}…`;
  if (text.length <= HEAD_MAX) return text;
  // Very long "characters" (stacked marks): the last one may be cut by the head, so it goes.
  return `${chars.slice(0, -1).join("")}…`;
}

type Block = Page["translations"][number]["blocks"][number];

/** One line per block, `<id> <type> [hidden]: <first text>`: objects would not fit one of every block in 3.5 KB. */
function outlineBlock(block: Block): string {
  const text = collectText(block.data)[0]?.trim() ?? "";
  const head = `${block.id} ${block.type}${block.hidden ? " [hidden]" : ""}`;
  return text ? `${head}: ${cut(text)}` : head;
}

/** A page in short for the AI: one line per block (id, type, hidden, first text), no full data. */
export function pageOutline(page: Page) {
  return {
    id: page.id,
    status: page.status,
    isHome: page.isHome,
    updatedAt: page.updatedAt,
    translations: page.translations.map(({ locale, title, slug, blocks }) => ({
      locale,
      title,
      slug,
      blocks: blocks.map(outlineBlock),
    })),
  };
}
