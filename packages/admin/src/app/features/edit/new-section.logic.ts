import { type Block, BlockSchema, type BlockType, type ListType, type Locale } from "@pagewell/schemas";
import { BLOCK_FORMS } from "../pages/block-forms";
import { COMPANY_FORMS } from "../pages/block-forms-company";
import { LIST_FORMS } from "../pages/block-forms-lists";
import { NEWS_FORMS } from "../pages/block-forms-news";
import { PERSONAL_FORMS } from "../pages/block-forms-personal";
import { STARTER_WORDS } from "../pages/starter-words";
import { starterBlock } from "../pages/templates";
import type { NewSection } from "./section-source";

export interface SectionKind {
  type: BlockType;
  name: string;
  /** A list section shows one of the website's lists. */
  list?: ListType;
}

export interface SectionGroup {
  name: string;
  kinds: SectionKind[];
}

/**
 * Old row sections became lists (31.8); post lists are drawn only on the front page. Services drew the same
 * cards as Cards, so only Cards is offered (31.21); pages that have Services still show them.
 */
const OLD_ROWS = ["menu-list", "team", "faq", "stats", "timeline", "steps", "testimonials"];
const OLD = new Set<string>([...OLD_ROWS, "latest-posts", "services"]);
const kindOf = (type: BlockType): SectionKind => {
  const form = BLOCK_FORMS[type];
  const list = form.fields.find((f) => f.kind === "list");
  return {
    type,
    name: form.label.replace(" (from Lists)", ""),
    ...(list?.kind === "list" && { list: list.listType }),
  };
};
const kinds = (forms: object) =>
  (Object.keys(forms) as BlockType[]).filter((t) => !OLD.has(t) && startsValid(t)).map(kindOf);

const OWN = new Set<string>([
  ...Object.keys(LIST_FORMS),
  ...Object.keys(COMPANY_FORMS),
  ...Object.keys(NEWS_FORMS),
  ...Object.keys(PERSONAL_FORMS),
]);

/** Every kind of section a page can have, by group; a kind whose start would not be saved is left out. */
export function sectionGroups(): SectionGroup[] {
  const basics = (Object.keys(BLOCK_FORMS) as BlockType[]).filter((t) => !OWN.has(t));
  return [
    { name: "Basics", kinds: kinds(Object.fromEntries(basics.map((t) => [t, 1]))) },
    { name: "From your lists", kinds: kinds(LIST_FORMS) },
    { name: "Company", kinds: kinds(COMPANY_FORMS) },
    { name: "News", kinds: kinds(NEWS_FORMS) },
    { name: "Personal", kinds: kinds(PERSONAL_FORMS) },
  ].filter((g) => g.kinds.length > 0);
}

/** The kinds whose name has every word of the search, in any group. */
export function findKinds(groups: SectionGroup[], search: string): SectionGroup[] {
  const words = search.toLocaleLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return groups;
  return groups
    .map((g) => ({
      ...g,
      kinds: g.kinds.filter((k) => words.every((w) => k.name.toLocaleLowerCase().includes(w))),
    }))
    .filter((g) => g.kinds.length > 0);
}

const PLACEHOLDER_LIST = "00000000000000000000000000";

/** Empty words get the starting words, so the new section has something to click and type over. */
const starter = (type: BlockType, locale: Locale, listId?: string): Block =>
  starterBlock(PLACEHOLDER_LIST, type, { ...BLOCK_FORMS[type].blank, ...(listId && { listId }) }, locale);

function startsValid(type: BlockType): boolean {
  const list = BLOCK_FORMS[type].fields.some((f) => f.kind === "list");
  return BlockSchema.safeParse(starter(type, "en", list ? PLACEHOLDER_LIST : undefined)).success;
}

/** A new section of this kind, with its first words in each language of the page. */
export function newSection(
  id: string,
  type: BlockType,
  locales: readonly Locale[],
  listId?: string,
): NewSection {
  return {
    id,
    type,
    data: Object.fromEntries(locales.map((l) => [l, starter(type, l, listId).data])),
  };
}

type NamedList = { texts: readonly { locale: Locale; name?: string }[] };

/** The first name of a new list in each language, "Prices 2" when "Prices" is taken (like "Make a copy"). */
export function newListTexts(
  type: ListType,
  locales: readonly Locale[],
  lists: readonly NamedList[],
): Partial<Record<Locale, { name: string }>> {
  const taken = new Set(lists.flatMap((l) => l.texts.map((t) => `${t.locale} ${t.name ?? ""}`)));
  const isFree = (n: number) =>
    locales.every((l) => !taken.has(`${l} ${nth(STARTER_WORDS[l].newList[type], n)}`));
  let n = 1;
  while (!isFree(n)) n++;
  return Object.fromEntries(locales.map((l) => [l, { name: nth(STARTER_WORDS[l].newList[type], n) }]));
}
const nth = (name: string, n: number) => (n === 1 ? name : `${name} ${n}`);
