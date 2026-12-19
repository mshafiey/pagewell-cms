import { inIds } from "../../db/db.js";
import { lists } from "../../db/schema/index.js";
import type { ReadDeps } from "./live.rules.js";

// The live lists. Only applying the site preview writes them; a list switched off is still
// returned, and the caller leaves it out (its `off` flag).

/** The live lists with these ids (no query for none). */
export const findLiveLists = (deps: ReadDeps, ids: readonly string[]) =>
  ids.length === 0 ? Promise.resolve([]) : deps.db.select().from(lists).where(inIds(lists.id, ids));

/** Every live list. Small: a site has at most a few dozen. */
export const allLiveLists = (deps: ReadDeps) => deps.db.select().from(lists);
