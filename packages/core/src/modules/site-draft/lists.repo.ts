import type { List, ListType } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { type Db, inIds } from "../../db/db.js";
import { lists } from "../../db/schema/index.js";

// Reads of lists. Only Apply writes the live table.

/** The lists visitors see. */
export const findLists = (db: Db, ids: string[]) =>
  ids.length === 0 ? Promise.resolve([]) : db.select().from(lists).where(inIds(lists.id, ids));

export const allLists = (db: Db) => db.select().from(lists);

/** Every list as the preview shows it: the live ones with the changed, new and removed ones on top. */
const previewLists = sql`(
  SELECT 'list:' || l.id AS "key", l.data FROM lists l
    WHERE 'list:' || l.id NOT IN (SELECT "key" FROM site_draft)
  UNION ALL
  SELECT "key", data FROM site_draft WHERE "key" LIKE 'list:%' AND data IS NOT NULL)`;

export const listKeys = async (db: Db): Promise<string[]> =>
  (await db.all<{ key: string }>(sql`SELECT "key" FROM ${previewLists}`)).map((r) => r.key);

type HeadRow = { id: string; type: ListType; texts: string; off: number; entries: number };

/** The lists without their entries, oldest first. */
export async function listHeads(db: Db) {
  const rows = await db.all<HeadRow>(sql`SELECT substr("key", 6) AS id, data->>'$.type' AS type,
    data->'$.texts' AS texts, data->'$.off' IS NOT NULL AS off, json_array_length(data, '$.entries') AS entries
    FROM ${previewLists} ORDER BY "key"`);
  return rows.map((r) => ({ ...r, texts: JSON.parse(r.texts) as List["texts"], off: r.off === 1 }));
}

/**
 * Every place in the preview that shows a list: a `listId` in a section of a page (drafts too). Only
 * content that names a `listId` is parsed, and the database does it, not the server.
 */
export const listUses = (db: Db) =>
  db.all<{ list: string; page: string; title: string | null; draft: number }>(sql`
    WITH part(page, title, body, draft) AS (
      SELECT t.page_id, t.title, t.blocks, p.status <> 'published' FROM page_translations t JOIN pages p ON p.id = t.page_id
        WHERE p.trashed_at IS NULL AND 'page:' || p.id NOT IN (SELECT "key" FROM site_draft)
      UNION ALL
      SELECT substr(d."key", 6), t.value->>'title', t.value->'blocks', 0
        FROM site_draft d, json_each(d.data, '$.translations') t WHERE d."key" LIKE 'page:%')
    SELECT j.atom AS list, part.page, min(part.title) AS title, part.draft
      FROM part, json_tree(CASE WHEN instr(part.body, '"listId"') > 0 THEN part.body ELSE '[]' END) j
      WHERE j."key" = 'listId' AND j.type = 'text' GROUP BY j.atom, part.page ORDER BY part.page`);
