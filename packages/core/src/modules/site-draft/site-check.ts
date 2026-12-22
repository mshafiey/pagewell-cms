import type { SiteCheckItem } from "@pagewell/schemas";

// The Check of "Edit my website", one pure rule for the admin screen and the AI's `check_website`.

export const EMPTY_LIST = "This list has nothing in it yet: a section that shows it stays empty.";
export const UNUSED_LIST = "No section shows this list.";
export const NO_MENU_LINK = "No menu link opens this page.";
export const NOT_IN_LANGUAGE =
  "This page is not in this language yet, so visitors who read it do not find the page.";
/** No page is the home page: there is no page to name, so the id is a word. */
export const NO_HOME = {
  id: "home",
  name: "Home page",
  note: "The website has no home page yet: at its main address visitors see only the newest posts.",
};

export type CheckList = { id: string; name: string; entries: number; used: boolean };
/** `missing`: the page has no words in the chosen language, so visitors of that language do not see it. */
export type CheckPage = { id: string; name: string; isHome: boolean; missing?: boolean };

/**
 * No home page; a list with nothing in it, or not shown anywhere; a page not in the language yet, or (not the home
 * page) that no link of the main or footer menu opens. `menuPages` null: the menus could not be read, so nothing is said about
 * the menu.
 */
export function siteChecks(
  lists: readonly CheckList[],
  pages: readonly CheckPage[],
  menuPages: ReadonlySet<string> | null,
): SiteCheckItem[] {
  return [
    ...(pages.some((p) => p.isHome) ? [] : [NO_HOME]),
    ...lists
      .filter((l) => l.entries === 0 || !l.used)
      .map((l) => ({ id: l.id, name: l.name, note: l.entries === 0 ? EMPTY_LIST : UNUSED_LIST })),
    ...pages
      .filter((p) => p.missing || (!p.isHome && menuPages !== null && !menuPages.has(p.id)))
      .map((p) => ({ id: p.id, name: p.name, note: p.missing ? NOT_IN_LANGUAGE : NO_MENU_LINK })),
  ];
}

/** One rule for the editor and the AI: a page is in a language when it has a translation in it. */
export const missingIn = (translations: readonly { locale: string }[], locale: string): boolean =>
  !translations.some((t) => t.locale === locale);

type Target = { kind: string; id?: string };
type Link = { target: Target; children?: readonly { target: Target }[] };

/** The pages the links of these menus open, children included. */
export const menuPageIds = (items: readonly Link[]): Set<string> =>
  new Set(
    items
      .flatMap((i) => [i.target, ...(i.children ?? []).map((c) => c.target)])
      .flatMap((t) => (t.kind === "page" && t.id ? [t.id] : [])),
  );
