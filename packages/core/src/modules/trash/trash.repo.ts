import { and, eq, inArray, isNotNull, lt, type SQL } from "drizzle-orm";
import { type Db, runBatch } from "../../db/db.js";
import { items, pages, posts, revisions } from "../../db/schema/index.js";
import { deleteGuestDataOf } from "../preview-links/preview-links.repo.js";

/** What the admin's core screens empty; plugin items go through their type (`items.trash.ts`). */
export type TrashKind = "post" | "page";
const TABLES = { post: posts, page: pages, item: items };
type Kind = keyof typeof TABLES;

const inTrash = (kind: Kind, extra?: SQL) =>
  and(kind === "post" ? eq(posts.type, "post") : undefined, isNotNull(TABLES[kind].trashedAt), extra);

/** Ids in the trash, oldest first; with `before`, only those trashed earlier. One query. */
export async function trashedIds(db: Db, kind: Kind, limit: number, before?: string): Promise<string[]> {
  const t = TABLES[kind];
  const rows = await db
    .select({ id: t.id })
    .from(t)
    .where(inTrash(kind, before ? lt(t.trashedAt, before) : undefined))
    .orderBy(t.trashedAt, t.id)
    .limit(limit);
  return rows.map((r) => r.id);
}

/**
 * Deletes the rows for good, with their revisions (items have none), guest links and guests' answers, in one
 * batch. Translations and tag links go with the row (`ON DELETE CASCADE`). Every statement checks "is in the
 * trash", so a live row, or one restored a moment ago, loses nothing. Returns the ids that went.
 */
export async function deleteTrashed(db: Db, kind: Kind, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const t = TABLES[kind];
  const gone = inTrash(kind, inArray(t.id, [...ids]));
  const which = db.select({ id: t.id }).from(t).where(gone);
  const history =
    kind === "item"
      ? []
      : [db.delete(revisions).where(and(eq(revisions.entityType, kind), inArray(revisions.entityId, which)))];
  const results = await runBatch(db, [
    ...history,
    ...deleteGuestDataOf(db, kind, which),
    db.delete(t).where(gone).returning({ id: t.id }),
  ]);
  return (results.at(-1) as { id: string }[]).map((r) => r.id);
}
