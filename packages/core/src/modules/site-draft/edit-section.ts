import type { BlockEnvelope, PagePart, SiteChange } from "@pagewell/schemas";
import { placeAfter, refuse, setAt } from "./edit.js";

type Translations = PagePart["translations"];
type Change<Op extends SiteChange["op"]> = Extract<SiteChange, { op: Op }>;
type OneSection = Change<"set_section" | "move_section" | "remove_section">;

const NO_SECTION = "There is no section with this id on the page";
const NO_PLACE = "There is no section with this id to put it after";

/**
 * Sections are stored per language. When the languages have the same kinds of sections in the same order, they
 * are the same sections: give them the same ids, so a move or a photo reaches every language.
 */
export function pairSections(translations: Translations): Translations {
  const [first, ...others] = translations;
  if (!first) return translations;
  const ids = new Set(first.blocks.map((b) => b.id));
  // Sections that already share ids are paired by them, whatever their order.
  const same = (blocks: BlockEnvelope[]) =>
    !blocks.some((b) => ids.has(b.id)) &&
    blocks.length === first.blocks.length &&
    blocks.every((b, n) => b.type === first.blocks[n]?.type);
  const paired = others.map((t) =>
    same(t.blocks)
      ? { ...t, blocks: t.blocks.map((b, n) => ({ ...b, id: first.blocks[n]?.id ?? b.id })) }
      : t,
  );
  return [first, ...paired];
}

export function addSection(page: PagePart, change: Change<"add_section">, id: string, i: number): PagePart {
  const { translations } = page;
  if (translations.some((t) => t.blocks.some((b) => b.id === id))) {
    return refuse(i, `The page already has a section with id "${id}"`);
  }
  const missing = translations.filter((t) => !change.data[t.locale]).map((t) => t.locale);
  if (missing.length > 0) {
    return refuse(i, `Send the section in every language of the page. Missing: ${missing.join(", ")}`);
  }
  let placed = false;
  const next = translations.map((t) => {
    const { type, hidden } = change;
    const block: BlockEnvelope = { id, type, data: change.data[t.locale] ?? {}, ...(hidden && { hidden }) };
    const blocks = placeAfter(t.blocks, block, change.after);
    placed ||= blocks !== null;
    return { ...t, blocks: blocks ?? [...t.blocks, block] };
  });
  return placed ? { translations: next } : refuse(i, NO_PLACE);
}

function editBlocks(blocks: BlockEnvelope[], change: OneSection, i: number): BlockEnvelope[] | null {
  const found = blocks.find((b) => b.id === change.section);
  if (!found) return null;
  const others = blocks.filter((b) => b !== found);
  if (change.op === "remove_section") return others;
  if (change.op === "move_section") return placeAfter(others, found, change.after);
  const path = change.path.split(".");
  if (path[0] !== "data" && change.path !== "hidden")
    return refuse(i, 'The path starts with data, or is "hidden"');
  const next =
    setAt(found, path, change.value ?? undefined) ?? refuse(i, `There is nothing at "${change.path}"`);
  return blocks.map((b) => (b === found ? (next as BlockEnvelope) : b));
}

/** Set, move or remove in every language that has the section (`set` with a language: only in that one). */
export function editPageSection(page: PagePart, change: OneSection, i: number): PagePart {
  const locale = change.op === "set_section" ? change.locale : undefined;
  const inScope = page.translations.filter((t) => locale === undefined || t.locale === locale);
  if (!inScope.some((t) => t.blocks.some((b) => b.id === change.section))) return refuse(i, NO_SECTION);
  let done = false;
  const translations = page.translations.map((t) => {
    const blocks = inScope.includes(t) ? editBlocks(t.blocks, change, i) : null;
    done ||= blocks !== null;
    return blocks ? { ...t, blocks } : t;
  });
  return done ? { translations } : refuse(i, NO_PLACE);
}
