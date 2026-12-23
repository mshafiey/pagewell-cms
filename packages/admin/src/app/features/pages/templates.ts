import {
  type Block,
  type BlockType,
  type Locale,
  MENU_LABEL_MAX,
  mapBlockFields,
  type SiteChange,
} from "@pagewell/schemas";
import { STARTER_WORDS } from "./starter-words";

// 31.17: the first sections of a new page, and a page in a language added later. The website templates went in
// 32.14c (the look comes from the theme).

/** The empty data of the sections a template page starts with (the admin's section forms use the same). */
export const SECTION_BLANKS = {
  "text-image": { body: { type: "doc", content: [{ type: "paragraph" }] }, imageSide: "end" },
  contact: { showMap: false },
  mosaic: { photos: [{ mediaId: "" }] },
} satisfies Partial<Record<BlockType, Record<string, unknown>>>;

/** A new section with its first words in each language. */
export type StarterSection = {
  id: string;
  type: string;
  data: Partial<Record<Locale, Record<string, unknown>>>;
};

/** A rich text with no words yet: the starting words go in its first paragraph. */
const isBlankDoc = (value: unknown): boolean =>
  typeof value === "object" && value !== null && !JSON.stringify(value).includes('"text":');
const starterDoc = (words: string) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: words }] }],
});

/** Empty words get the starting words, so the new section has something to click and type over. */
export function starterBlock(id: string, type: BlockType, blank: object, locale: Locale): Block {
  const block = { id, type, data: structuredClone(blank) } as Block;
  const words = STARTER_WORDS[locale].starter;
  return mapBlockFields(block, (value, _path, isWords) => {
    if (!isWords) return value;
    if (value === "") return words;
    return isBlankDoc(value) ? starterDoc(words) : value;
  });
}

/** A new section of this kind, with its first words in each language of the page. */
export const starterSection = (
  id: string,
  type: BlockType,
  blank: object,
  locales: readonly Locale[],
): StarterSection => ({
  id,
  type,
  data: Object.fromEntries(locales.map((l) => [l, starterBlock(id, type, blank, l).data])),
});

/** "New page" (31.17): one starting text section, linked at the end of the main menu in every language. */
export function blankPageChanges(c: { locales: readonly Locale[]; newId: () => string }): {
  id: string;
  changes: SiteChange[];
} {
  const id = c.newId();
  const sections = [starterSection(c.newId(), "text-image", SECTION_BLANKS["text-image"], c.locales)];
  const slug = `page-${id.slice(-6).toLowerCase()}`;
  return { id, changes: linkedPage(id, slug, (l) => STARTER_WORDS[l].newPage, sections, c.locales) };
}

/** A page with its sections in every language, and its link at the end of each language's main menu. */
function linkedPage(
  id: string,
  slug: string,
  title: (l: Locale) => string,
  sections: StarterSection[],
  locales: readonly Locale[],
): SiteChange[] {
  const translations = locales.map((locale) => ({
    locale,
    title: title(locale),
    slug,
    // Checked against BlockSchema in templates.test.ts.
    blocks: sections.map((s) => ({ id: s.id, type: s.type, data: s.data[locale] })) as Block[],
  }));
  const links: SiteChange[] = locales.map((locale) => ({
    op: "add_menu_item",
    menu: "main",
    locale,
    item: { label: title(locale), target: { kind: "page", id }, children: [] },
  }));
  const page: SiteChange = { op: "add_page", id, translations };
  return [page, ...links];
}

type Translation = Extract<SiteChange, { op: "replace_page" }>["translations"][number];

/**
 * 31.22: a page the website has no words for in this language yet (the language was turned on later). It starts
 * as a copy of the main language's words, with the same section ids so a move or a photo still reaches every
 * language, and gets its link, named like the page, at the end of this language's main menu. The front page needs
 * no link.
 */
export function pageInLanguageChanges(
  id: string,
  translations: readonly Translation[],
  c: { locale: Locale; main: Locale; isHome: boolean },
): SiteChange[] {
  const from = translations.find((t) => t.locale === c.main) ?? translations[0];
  if (!from || translations.some((t) => t.locale === c.locale)) return [];
  const copy = { ...structuredClone(from), locale: c.locale };
  const page: SiteChange = { op: "replace_page", page: id, translations: [...translations, copy] };
  if (c.isHome) return [page];
  // A page title may be longer than a menu link's words.
  const label = from.title.slice(0, MENU_LABEL_MAX).trim();
  const item = { label, target: { kind: "page" as const, id }, children: [] };
  return [page, { op: "add_menu_item", menu: "main", locale: c.locale, item }];
}
