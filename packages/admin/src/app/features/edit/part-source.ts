// Where the words, the photo and the link of a part are stored, and the changes that write them (31.11).
import {
  type Block,
  type List,
  type Locale,
  type LookPart,
  type Menu,
  type MenuTarget,
  mapBlockFields,
  type PagePart,
  type RichTextDoc,
  type SiteChange,
  type SiteTexts,
} from "@pagewell/schemas";
import { LINKED_LISTS } from "../lists/list-words";
import { BLOCK_FORMS } from "../pages/block-forms";
import { type NewPage, pageTitleChanges } from "./page-title";
import { type MenuLinkSource, menuPart, textsPart } from "./part-source-site";
import type { PreviewParts } from "./parts.logic";
import { pageSection, type SectionSource } from "./section-source";

type Data = Record<string, unknown>;
/** The words of one language. `doc`: a text with headings and lists, written in its own window. */
export interface Words {
  text: string;
  doc?: RichTextDoc;
  /** Shown when this language has no words of its own. */
  instead: string;
  set: (value: string | RichTextDoc) => SiteChange[];
}
export interface Photo {
  id: string;
  set: (id: string) => SiteChange[];
}
export interface LinkWriter {
  hrefIn: (locale: Locale) => string | undefined;
  titleIn: (locale: Locale) => string | undefined;
}
export interface Link {
  /** As it is stored: content by its id, or an address. */
  value: MenuTarget | null;
  optional: boolean;
  /** False: the link is only in the language on the screen. */
  /** Which languages the change reaches, in plain words. */
  note: string;
  set: (target: MenuTarget | null, writer: LinkWriter) => SiteChange[];
}
export interface PartSource {
  words?: Words;
  photo?: Photo;
  link?: Link;
  /** The whole section: its look, place, copy and removal (31.12). */
  section?: SectionSource;
  /** The look of the whole website: colours, letters, corners (31.13). */
  site?: LookPart;
  /** A link of a menu: move, add, remove (31.14). */
  menuLink?: MenuLinkSource;
}
export interface SourceContext {
  preview: PreviewParts;
  locale: Locale;
  main: Locale;
  /** The chosen page is new in the test preview: its address and menu link follow its title (31.24 S6). */
  newPage?: NewPage | null;
}

const split = (address: string): [kind: string, id: string, path: string[]] => {
  const colon = address.indexOf(":");
  if (colon < 0) return [address.split(".")[0] ?? "", "", address.split(".").slice(1)];
  const [id = "", ...path] = address.slice(colon + 1).split(".");
  return [address.slice(0, colon), id, path];
};

/** The key of the part that holds this address, or undefined for what is changed on its own screen (posts, categories). */
export function partKey(address: string, { page }: PreviewParts, locale: Locale): string | undefined {
  const [kind, id, path] = split(address);
  if (kind === "texts") return "texts";
  if (kind === "site") return "look";
  if (kind === "menu") return `menu:${id}:${locale}`;
  if (kind === "list" || kind === "page") return `${kind}:${id}`;
  // A site without a home page shows no sections of its own (32.14c: the design's front page is gone).
  if (kind !== "s" || page === "front") return undefined;
  return path.length === 0 || path[0] === "data" ? `page:${page}` : undefined;
}

export const read = (value: unknown, path: readonly string[]): unknown =>
  path.reduce<unknown>((v, key) => (v as Data | undefined)?.[key], value);
export const text = (value: unknown) => (typeof value === "string" ? value : "");

export function partSource(address: string, data: unknown, c: SourceContext): PartSource {
  const [kind, id, path] = split(address);
  switch (kind) {
    case "s":
      if (path.length === 0) return wholeSection(id, data, c);
      return path[0] === "data" ? blockPart(id, path, data as PagePart, c) : {};
    case "list":
      return listPart(id, path, data as List, c);
    case "menu":
      return menuPart(id, path.map(Number), data as Menu, c);
    case "site":
      return { site: data as LookPart };
    case "texts":
      return textsPart(path[0] ?? "", data as { siteName: Data[]; siteTexts?: SiteTexts }, c);
    case "page": {
      const words = data as PagePart;
      const title = (l: Locale) => words.translations.find((t) => t.locale === l)?.title ?? "";
      const set = (value: unknown) => pageTitleChanges(id, words, text(value), c.locale, c.newPage);
      return { words: { text: title(c.locale), instead: title(c.main), set } };
    }
    default:
      return {};
  }
}

function wholeSection(id: string, data: unknown, c: SourceContext): PartSource {
  const { page } = c.preview;
  const section = page === "front" ? undefined : pageSection(id, page, data as PagePart, c.locale);
  return section ? { section } : {};
}

const isWords = (block: Block, wanted: string): boolean => {
  let found = false;
  mapBlockFields(block, (value, path, words) => {
    if (path === wanted) found = words;
    return value;
  });
  return found;
};

function blockPart(section: string, path: string[], page: PagePart, c: SourceContext): PartSource {
  const blockIn = (l: Locale) =>
    page.translations.find((t) => t.locale === l)?.blocks.find((b) => b.id === section) as Block | undefined;
  const block = blockIn(c.locale);
  if (!block) return {};
  const at = path.join(".");
  const value = read(block, path);
  const one = { op: "set_section", page: c.preview.page, section } as const;
  const link = blockLink(blockIn, block, path, page, one, c);
  const photo = (id: string): PartSource => ({
    photo: { id, set: (next) => [{ ...one, path: at, value: next }] },
    ...link,
  });
  // The dashed photo place of a section with no photo yet (site-render `photoOr`).
  if (value === undefined && path.at(-1) === "mediaId") return photo("");
  if (value === undefined || (typeof value === "object" && !("content" in (value as Data)))) return link;
  if (!isWords(block, at)) return photo(text(value));
  const words: Words = {
    text: text(value),
    ...(typeof value === "object" && { doc: value as RichTextDoc }),
    instead: text(read(blockIn(c.main), path)),
    set: (next) => [{ ...one, path: at, locale: c.locale, value: next }],
  };
  return { words, ...link };
}

export const ALL_LANGUAGES = "Changes in all languages.";
export const ONE_LANGUAGE_MENU = "Only in this language: every language has its own menu.";

type OneSection = { op: "set_section"; page: string; section: string };

/** The path of the link of a button (`data.cta.label`) or of an entry (`data.cards.2`), by the form of its section. */
function linkPath(block: Block, path: string[]): { path: string[]; isPlain: boolean } | undefined {
  const form = BLOCK_FORMS[block.type];
  const [, key = "", index, inner] = path;
  const field = form?.fields.find((f) => f.key === key);
  if (field?.kind === "link") return { path: path.slice(0, 2), isPlain: false };
  if (index === undefined || form?.list?.key !== key) return undefined;
  const own = form.list.item.find((f) => f.kind === "link" || f.key === "href");
  // A word of the entry has its own tabs; only the entry itself and its button lead somewhere.
  if (!own || (inner !== undefined && inner !== own.key)) return undefined;
  return { path: ["data", key, index, own.key], isPlain: own.kind !== "link" };
}

function blockLink(
  blockIn: (l: Locale) => Block | undefined,
  block: Block,
  path: string[],
  page: PagePart,
  one: OneSection,
  _c: SourceContext,
): PartSource {
  const found = linkPath(block, path);
  if (!found) return {};
  const at = found.path.join(".");
  const stored = read(block, found.path);
  const href = text(found.isPlain ? stored : (stored as Data | undefined)?.href);
  const set: Link["set"] = (target, { hrefIn, titleIn }) => {
    if (!target) return [{ ...one, path: at }];
    return page.translations.map(({ locale }) => {
      const to = hrefIn(locale);
      if (found.isPlain) return { ...one, path: at, locale, value: to };
      // A button keeps its words; a new one is named after where it leads.
      if (read(blockIn(locale), found.path)) return { ...one, path: `${at}.href`, locale, value: to };
      const label = titleIn(locale) || (to ?? "").replace(/^(https?:\/\/|tel:)/, "");
      return { ...one, path: at, locale, value: { label, href: to } };
    });
  };
  // A button of its own section ("Call to action") cannot lead nowhere.
  const optional = block.type !== "cta";
  return { link: { value: href ? { kind: "url", href } : null, optional, note: ALL_LANGUAGES, set } };
}

function listPart(
  list: string,
  [first = "", field = ""]: string[],
  data: List,
  c: SourceContext,
): PartSource {
  const wordsOf = (texts: readonly object[], key: string): Omit<Words, "set"> => {
    const word = (l: Locale) => text((texts as Data[]).find((t) => t.locale === l)?.[key]);
    return { text: word(c.locale), instead: word(c.main) };
  };
  const input = (key: string, value: unknown) => ({ [c.locale]: { [key]: text(value) } });
  if (!first.startsWith("i:")) {
    const set = (value: unknown): SiteChange[] => [{ op: "set_list", list, texts: input(first, value) }];
    return { words: { ...wordsOf(data.texts, first), set } };
  }
  const id = first.slice(2);
  const entry = data.entries.find((e) => e.id === id);
  if (!entry) return {};
  const one = { op: "set_list_entry", list, entry: id } as const;
  if (field === "mediaId")
    return { photo: { id: entry.mediaId ?? "", set: (mediaId) => [{ ...one, mediaId }] } };
  if (field === "") {
    if (!LINKED_LISTS.has(data.type)) return {};
    const set: Link["set"] = (target) => [{ ...one, target }];
    return { link: { value: entry.target ?? null, optional: true, note: ALL_LANGUAGES, set } };
  }
  const set = (value: unknown): SiteChange[] => [{ ...one, texts: input(field, value) }];
  return { words: { ...wordsOf(entry.texts, field), set } };
}
