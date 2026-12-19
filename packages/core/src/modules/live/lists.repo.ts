import type { Db } from "../../db/db.js";
import { inIds } from "../../db/db.js";
import { lists } from "../../db/schema/index.js";

/** The live lists with these ids (no query for none). Only applying the site preview writes them. */
export const findLiveLists = (db: Db, ids: readonly string[]) =>
  ids.length === 0 ? Promise.resolve([]) : db.select().from(lists).where(inIds(lists.id, ids));

/** Every live list. Small: a site has at most a few dozen. */
export const allLiveLists = (db: Db) => db.select().from(lists);
