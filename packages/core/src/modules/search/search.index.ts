import { type List, type Locale, listMainField, listWordsIn, type Page, type Post } from "@pagewell/schemas";
import type { Db } from "../../db/db.js";
import type { Deps } from "../../deps.js";
import { findLiveLists } from "../live/lists.repo.js";
import { findPage } from "../pages/pages.repo.js";
import { findPost } from "../posts/posts.repo.js";
import { DEFAULT_SETTINGS } from "../settings/settings.defaults.js";
import { readSettingValue } from "../settings/settings.repo.js";
import { type IndexRow, replaceIndex } from "./search.repo.js";
import { collectText, indexText } from "./search.text.js";

/** The live lists that pages show, and the main language: its words stand in for missing ones. */
export type ShownLists = { byId: ReadonlyMap<string, List>; main: Locale };
const NO_LISTS: ShownLists = { byId: new Map(), main: DEFAULT_SETTINGS.defaultLocale };

type Translation = (Post | Page)["translations"][number];

/** Blocks a visitor sees: a hidden block's words are not found either. */
const shownBlocks = (t: Translation) => ("blocks" in t ? t.blocks.filter((b) => !b.hidden) : []);
const listIdsOf = (t: Translation) =>
  shownBlocks(t).flatMap(({ data: { listId } }) => (typeof listId === "string" ? [listId] : []));

/** The live lists these posts or pages show (no query when they show none). */
export async function listsOn(db: Db, entities: readonly (Post | Page)[]): Promise<ShownLists> {
  const ids = entities.flatMap((e) => e.translations.flatMap(listIdsOf));
  if (ids.length === 0) return NO_LISTS;
  const [rows, main] = await Promise.all([
    findLiveLists({ db }, [...new Set(ids)]),
    readSettingValue<Locale>(db, "defaultLocale"),
  ]);
  return { byId: new Map(rows.map((l) => [l.id, l.data])), main: main ?? NO_LISTS.main };
}

/** The words of a list as the page shows them. */
function listWords(list: List | undefined, locale: Locale, defaultLocale: Locale): string[] {
  if (!list || list.off) return [];
  const words = (texts: readonly object[], named: string) =>
    collectText(listWordsIn(texts, named, { locale, defaultLocale }));
  const entries = list.entries.filter((e) => !e.hidden);
  return [...words(list.texts, "name"), ...entries.flatMap((e) => words(e.texts, listMainField(list.type)))];
}

/** The search rows of a post or page: none unless published and not in the trash. */
export function indexRows(entity: Post | Page | undefined, lists: ShownLists = NO_LISTS): IndexRow[] {
  if (entity?.status !== "published" || entity.trashedAt) return [];
  return translationRows(entity.translations, lists);
}

/** One search row per language: the title, the text and the words of the lists it shows. */
export function translationRows(
  translations: readonly Translation[],
  lists: ShownLists = NO_LISTS,
): IndexRow[] {
  return translations.map((t) => {
    const locale = t.locale as Locale;
    const content = "body" in t ? [t.summary ?? "", ...collectText(t.body)] : collectText(shownBlocks(t));
    const words = listIdsOf(t).flatMap((id) => listWords(lists.byId.get(id), locale, lists.main));
    return {
      locale,
      title: indexText(t.title, locale),
      body: indexText([...content, ...words].join(" "), locale),
    };
  });
}

/** Rebuilds the search rows of one post or page: indexed only while published and not in the trash. */
export async function indexEntity(deps: Pick<Deps, "db">, type: "post" | "page", id: string): Promise<void> {
  const entity = type === "post" ? await findPost(deps.db, id) : await findPage(deps.db, id);
  const rows = indexRows(entity, await listsOn(deps.db, entity ? [entity] : []));
  await replaceIndex(deps.db, { type, id, rows });
}

/** Keeps the index in sync with content changes. Call once per request, next to `createDeps`. */
export function registerSearchIndex(deps: Pick<Deps, "db" | "hooks">): void {
  deps.hooks.on("content:afterChange", ({ type, id }) => indexEntity(deps, type, id));
}
