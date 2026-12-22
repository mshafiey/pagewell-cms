import { type Db, runBatch } from "../../db/db.js";
import type { Deps } from "../../deps.js";
import type { ContentType } from "../../plugins/contract.js";
import { liveItemEntries, siteLocalesFor } from "../items/items.search.js";
import { loadPages } from "../pages/pages.repo.js";
import { loadPosts } from "../posts/posts.repo.js";
import { indexRows, listsOn } from "./search.index.js";
import {
  type IndexState,
  type ItemIndexState,
  indexStateStatement,
  itemIndexStateStatement,
  listLiveIds,
  listLiveItems,
  readRebuildStates,
  replaceIndexStatements,
} from "./search.repo.js";

/**
 * The version of the index text rules (`collectText`, `indexText`, `indexRows`). Raise it by one
 * when they change: the job then builds the rows of older saves again.
 */
export const INDEX_VERSION = 1;
/** Posts, pages or items per run: about 8 queries, far below the 50 of one request. */
export const REBUILD_PER_RUN = 20;

/** Where the next run starts after a run of `count` ids of `type` that ended with `last`. */
function nextState(state: IndexState, type: "post" | "page", count: number, last?: string): IndexState {
  if (count === REBUILD_PER_RUN) return { done: state.done, type, after: last };
  return type === "post" ? { done: state.done, type: "page" } : { done: INDEX_VERSION };
}

async function rebuildPostsAndPages(db: Db, state: IndexState): Promise<number> {
  const type = state.type === "page" ? "page" : "post";
  const ids = await listLiveIds(db, type, state.after, REBUILD_PER_RUN);
  const live = type === "post" ? await loadPosts(db, ids) : await loadPages(db, ids);
  const lists = await listsOn(db, live);
  await runBatch(db, [
    ...replaceIndexStatements(
      db,
      live.map((entity) => ({ type, id: entity.id, rows: indexRows(entity, lists) })),
    ),
    indexStateStatement(db, nextState(state, type, ids.length, ids.at(-1))),
  ]);
  return ids.length;
}

/**
 * The item rebuild to run, or null when every searchable content type is covered at this version.
 * A plugin that adds `search` to a type (or a new plugin) starts one: its live items get rows too.
 */
function itemWork(state: ItemIndexState | null, searchable: readonly ContentType[]): ItemIndexState | null {
  if (state && state.done === INDEX_VERSION && !state.complete) return state;
  const types = searchable.map((t) => t.id).sort();
  const covered = state?.done === INDEX_VERSION && types.every((id) => state.types.includes(id));
  return covered || types.length === 0 ? null : { done: INDEX_VERSION, types, complete: false };
}

/** One step over the live items: their published copy only, drafts never. About 4 queries. */
async function rebuildItems(db: Db, state: ItemIndexState, searchable: readonly ContentType[]) {
  const types = searchable.filter((t) => state.types.includes(t.id));
  const rows = types.length
    ? await listLiveItems(
        db,
        types.map((t) => t.id),
        state.after,
        REBUILD_PER_RUN,
      )
    : [];
  const entries = liveItemEntries(types, rows, await siteLocalesFor(db, types));
  const next: ItemIndexState =
    rows.length === REBUILD_PER_RUN
      ? { ...state, after: rows.at(-1)?.id }
      : { done: INDEX_VERSION, types: state.types, complete: true };
  await runBatch(db, [...replaceIndexStatements(db, entries), itemIndexStateStatement(db, next)]);
  return rows.length;
}

/**
 * One step of the index rebuild, for the frequent job: posts, then pages, then the live items of
 * plugin content types whose page has a `search` function (`types`: every registered type).
 * 1 query when the index is up to date. Safe to run twice or at the same time: each step rewrites
 * whole entities and its state in one batch. Returns how many entities it built again.
 */
export async function rebuildSearchIndex(
  deps: Pick<Deps, "db">,
  types: readonly ContentType[] = [],
): Promise<number> {
  const states = await readRebuildStates(deps.db);
  const pages = states.pages ?? { done: 0 };
  if (pages.done < INDEX_VERSION) return rebuildPostsAndPages(deps.db, pages);
  const searchable = types.filter((t) => t.page?.search);
  const work = itemWork(states.items, searchable);
  return work ? rebuildItems(deps.db, work, searchable) : 0;
}

/** Every step at once, for a command that may take its time. Never in a request: the steps are its query budget. */
export async function rebuildWholeIndex(
  deps: Pick<Deps, "db">,
  types: readonly ContentType[] = [],
): Promise<void> {
  const searchable = types.filter((t) => t.page?.search);
  for (;;) {
    const { pages, items } = await readRebuildStates(deps.db);
    if (pages?.done === INDEX_VERSION && !itemWork(items, searchable)) return;
    await rebuildSearchIndex(deps, types);
  }
}
