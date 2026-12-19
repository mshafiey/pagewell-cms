import { type BlockEnvelope, PAGE_BLOCKS_MAX, type Page, type PageBlockChange } from "@pagewell/schemas";
import { AppError } from "../../errors.js";

type Translations = Page["translations"];

const fail = (i: number, message: string): never => {
  throw new AppError("validation", "A change could not be made, see the list", {
    [`changes.${i}`]: [message],
  });
};

function place(blocks: BlockEnvelope[], block: BlockEnvelope, after: string | null | undefined, i: number) {
  if (after === undefined) return [...blocks, block];
  if (after === null) return [block, ...blocks];
  const at = blocks.findIndex((b) => b.id === after);
  if (at < 0) return fail(i, `No block with id "${after}" to put it after`);
  return [...blocks.slice(0, at + 1), block, ...blocks.slice(at + 1)];
}

function apply(blocks: BlockEnvelope[], change: PageBlockChange, i: number): BlockEnvelope[] {
  if (change.op === "add_block") {
    if (blocks.some((b) => b.id === change.block.id))
      return fail(i, `A block with id "${change.block.id}" exists`);
    return place(blocks, change.block, change.after, i);
  }
  const found = blocks.find((b) => b.id === change.id);
  if (!found) return fail(i, `No block with id "${change.id}"`);
  const others = blocks.filter((b) => b !== found);
  if (change.op === "remove_block") return others;
  if (change.op === "move_block") {
    if (change.after === change.id) return fail(i, "A block cannot go after itself");
    return place(others, found, change.after, i);
  }
  if (!change.data && change.hidden === undefined) return fail(i, "Send data, hidden or both");
  const hidden = change.hidden === undefined ? {} : { hidden: change.hidden };
  const updated = { ...found, data: { ...found.data, ...change.data }, ...hidden };
  return blocks.map((b) => (b === found ? updated : b));
}

/**
 * Applies the changes in order to a copy of the translations. A missing locale or block id refuses the
 * whole list; the blocks themselves are checked afterwards by the save (strict for the AI).
 */
export function applyBlockChanges(translations: Translations, changes: PageBlockChange[]): Translations {
  const next = translations.map((t) => ({ ...t, blocks: [...t.blocks] }));
  for (const [i, change] of changes.entries()) {
    const t = next.find((x) => x.locale === change.locale);
    if (!t) return fail(i, `The page has no "${change.locale}" translation`);
    t.blocks = apply(t.blocks, change, i);
    if (t.blocks.length > PAGE_BLOCKS_MAX) return fail(i, `A page has at most ${PAGE_BLOCKS_MAX} blocks`);
  }
  return next as Translations;
}
