import { runBatch } from "../../db/db.js";
import type { Deps } from "../../deps.js";
import { loadPages } from "../pages/pages.repo.js";
import { loadPosts } from "../posts/posts.repo.js";
import { indexRows, listsOn } from "./search.index.js";
import {
  type IndexState,
  indexStateStatement,
  listLiveIds,
  readIndexState,
  replaceIndexStatements,
} from "./search.repo.js";

/**
 * The version of the index text rules (`collectText`, `indexText`, `indexRows`). Raise it by one
 * when they change: the job then builds the rows of older saves again.
 */
export const INDEX_VERSION = 1;
/** Posts or pages per run: about 8 queries, far below the 50 of one request. */
export const REBUILD_PER_RUN = 20;

/** Where the next run starts after a run of `count` ids of `type` that ended with `last`. */
function nextState(state: IndexState, type: "post" | "page", count: number, last?: string): IndexState {
  if (count === REBUILD_PER_RUN) return { done: state.done, type, after: last };
  return type === "post" ? { done: state.done, type: "page" } : { done: INDEX_VERSION };
}

/**
 * One step of the index rebuild, for the frequent job. 1 query when the index is up to date.
 * Safe to run twice or at the same time: each step rewrites whole entities and its state in one
 * batch. Returns how many posts or pages it built again.
 */
export async function rebuildSearchIndex(deps: Pick<Deps, "db">): Promise<number> {
  const state = (await readIndexState(deps.db)) ?? { done: 0 };
  if (state.done >= INDEX_VERSION) return 0;
  const type = state.type ?? "post";
  const ids = await listLiveIds(deps.db, type, state.after, REBUILD_PER_RUN);
  const live = type === "post" ? await loadPosts(deps.db, ids) : await loadPages(deps.db, ids);
  const lists = await listsOn(deps.db, live);
  await runBatch(deps.db, [
    ...replaceIndexStatements(
      deps.db,
      live.map((entity) => ({ type, id: entity.id, rows: indexRows(entity, lists) })),
    ),
    indexStateStatement(deps.db, nextState(state, type, ids.length, ids.at(-1))),
  ]);
  return ids.length;
}
