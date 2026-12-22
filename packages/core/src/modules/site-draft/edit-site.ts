import {
  type Locale,
  type LookPart,
  type Menu,
  SITE_CHANGE_PARTS_MAX,
  type SiteChange,
  type SiteTexts,
  type Theme,
} from "@pagewell/schemas";
import type { Ids } from "../../ports/ids.js";
import { mainFirst } from "../main-first.js";
import { refuse } from "./edit.js";
import { editList, type ListDraft } from "./edit-list.js";
import { editMenu } from "./edit-menu.js";
import { addSection, editPageSection, pairSections } from "./edit-section.js";
import type { LoadedPart, PartData, TextsPart } from "./parts.js";

/** What "What changed" shows for each kind of change. */
export const CHANGE_LABELS: Record<SiteChange["op"], string> = {
  set_look: "Look of the website changed",
  set_theme: "Theme changed",
  set_theme_files: "Theme changed",
  set_texts: "Site texts changed",
  add_page: "Page added",
  set_page: "Page name or address changed",
  remove_page: "Page removed",
  add_menu_item: "Menu link added",
  set_menu_item: "Menu link changed",
  move_menu_item: "Menu link moved",
  remove_menu_item: "Menu link removed",
  set_menu: "Menu changed",
  replace_page: "Page changed",
  add_section: "Section added",
  set_section: "Section changed",
  move_section: "Section moved",
  remove_section: "Section removed",
  add_list: "List added",
  set_list: "List name or text changed",
  hide_list: "List turned on or off",
  copy_list: "List copied",
  remove_list: "List deleted",
  add_list_entry: "List entry added",
  set_list_entry: "List entry changed",
  hide_list_entry: "List entry hidden or shown",
  copy_list_entry: "List entry copied",
  move_list_entry: "List entry moved",
  remove_list_entry: "List entry deleted",
};

/** A change with the id a new page, section, list or entry gets, so the same call can name it again. */
export type ReadyChange = SiteChange & { newId: string };
export const withIds = (changes: SiteChange[], ids: Ids): ReadyChange[] =>
  changes.map((c) => ({ ...c, newId: ("id" in c && c.id) || ids.newId() }));

/** The part a change is about. */
export function partKeyOf(change: ReadyChange): string {
  if (change.op === "add_list" || change.op === "copy_list") return `list:${change.newId}`;
  if ("list" in change) return `list:${change.list}`;
  switch (change.op) {
    case "set_theme":
    case "set_theme_files":
      return "theme";
    case "set_look":
      return "look";
    case "set_texts":
      return "texts";
    case "add_page":
      return `page:${change.newId}`;
    case "add_menu_item":
    case "set_menu_item":
    case "move_menu_item":
    case "remove_menu_item":
    case "set_menu":
      return `menu:${change.menu}:${change.locale}`;
    default:
      return `page:${change.page}`;
  }
}

/** The lists that are only read: the ones `copy_list` copies. */
export const copiedKeysOf = (changes: ReadyChange[]) =>
  changes.flatMap((c) => (c.op === "copy_list" ? [`list:${c.list}`] : []));

export function partKeysOf(changes: ReadyChange[]): string[] {
  const keys = [...new Set(changes.map(partKeyOf))];
  if (keys.length > SITE_CHANGE_PARTS_MAX) {
    refuse(0, `One call may change at most ${SITE_CHANGE_PARTS_MAX} different parts of the website`);
  }
  return keys;
}

function setLook(part: LookPart, change: Extract<SiteChange, { op: "set_look" }>): LookPart {
  const { hours = part.hours, timeZone = part.timeZone } = change;
  return {
    look: { ...part.look, ...change.look },
    ...(hours && { hours }),
    ...(timeZone && { timeZone }),
  };
}

function setTexts(part: TextsPart, change: Extract<SiteChange, { op: "set_texts" }>): TextsPart {
  const { locale } = change;
  const { name, ...others } = change.texts;
  const put = <T extends { locale: string }>(list: T[], entry: T) =>
    list.some((x) => x.locale === locale)
      ? list.map((x) => (x.locale === locale ? { ...x, ...entry } : x))
      : [...list, entry];
  const siteTexts: SiteTexts | undefined =
    Object.keys(others).length > 0 ? put(part.siteTexts ?? [], { locale, ...others }) : part.siteTexts;
  return {
    siteName: name === undefined ? part.siteName : put(part.siteName, { locale, name }),
    ...(siteTexts && { siteTexts }),
  };
}

/** Only the files sent change; null takes a file out. The whole theme is checked afterwards, as for `set_theme`. */
function setThemeFiles(
  theme: Theme | null,
  change: Extract<SiteChange, { op: "set_theme_files" }>,
  i: number,
) {
  if (theme === null) return refuse(i, "The website has no theme yet. Send the whole theme with set_theme");
  const files = Object.entries({ ...theme.files, ...change.files }).filter(([, text]) => text !== null);
  return { name: change.name ?? theme.name, files: Object.fromEntries(files) };
}

const titleOf = (page: PartData["page"], main: Locale) =>
  mainFirst(page.translations, main)[0]?.title ?? null;

type Result = { data: unknown; subject: string | null };

function editPage(part: LoadedPart, change: ReadyChange, i: number, main: Locale): Result {
  if (change.op === "add_page") {
    if (part.data !== null || part.rev !== "") return refuse(i, "A page with this id exists already");
    const page = { translations: change.translations };
    return { data: page, subject: titleOf(page, main) };
  }
  if (part.data === null) return refuse(i, "There is no such page on the website");
  const page = part.data as PartData["page"];
  const subject = titleOf(page, main);
  if (change.op === "remove_page") {
    if (part.isHome)
      return refuse(i, "This is the front page. Choose another front page before you remove it");
    return { data: null, subject };
  }
  if (change.op === "replace_page") return { data: { translations: change.translations }, subject };
  if (change.op === "set_page") {
    const { locale, fields } = change;
    if (!page.translations.some((t) => t.locale === locale)) {
      return refuse(i, `The page has no "${locale}" translation`);
    }
    const translations = page.translations.map((t) => (t.locale === locale ? { ...t, ...fields } : t));
    return { data: { translations }, subject };
  }
  const paired = { translations: pairSections(page.translations) };
  if (change.op === "add_section") return { data: addSection(paired, change, change.newId, i), subject };
  if (change.op === "set_section" || change.op === "move_section" || change.op === "remove_section") {
    return { data: editPageSection(paired, change, i), subject };
  }
  return refuse(i, "This change does not fit a page");
}

/** One change made to its part of `parts`; `main`: the site's main language. Nothing is checked against the schemas yet (`checkPart`). */
export function editPart(
  parts: Map<string, LoadedPart>,
  change: ReadyChange,
  i: number,
  main: Locale,
): Result {
  const part = parts.get(partKeyOf(change)) as LoadedPart;
  if ("list" in change || change.op === "add_list") {
    const source = "list" in change ? (parts.get(`list:${change.list}`)?.data as ListDraft | null) : null;
    return editList(part, change, source, i);
  }
  switch (change.op) {
    case "set_theme":
      return { data: change.theme, subject: null };
    case "set_theme_files":
      return { data: setThemeFiles(part.data as Theme | null, change, i), subject: null };
    case "set_look":
      return { data: setLook(part.data as LookPart, change), subject: null };
    case "set_texts":
      return { data: setTexts(part.data as TextsPart, change), subject: null };
    case "add_menu_item":
    case "set_menu_item":
    case "move_menu_item":
    case "remove_menu_item":
    case "set_menu": {
      const empty: Menu = { id: change.newId, key: change.menu, locale: change.locale, items: [] };
      const { menu, subject } = editMenu((part.data as Menu | null) ?? empty, change, i);
      return { data: menu, subject };
    }
    default:
      return editPage(part, change, i, main);
  }
}
