import { and, eq, inArray, isNotNull, lt, type SQL } from "drizzle-orm";
import { type Db, runBatch } from "../../db/db.js";
import { pages, posts, revisions } from "../../db/schema/index.js";
import { deleteGuestDataOf } from "../preview-links/preview-links.repo.js";

export type TrashKind = "post" | "page";

// Plugin content types live in `posts` too; their trash is the plugin's business.
const trashedPosts = (extra?: SQL) => and(eq(posts.type, "post"), isNotNull(posts.trashedAt), extra);
const trashedPages = (extra?: SQL) => and(isNotNull(pages.trashedAt), extra);

/** Ids in the trash, oldest first; with `before`, only those trashed earlier. One query. */
export async function trashedIds(db: Db, kind: TrashKind, limit: number, before?: string): Promise<string[]> {
  const rows =
    kind === "post"
      ? await db
          .select({ id: posts.id })
          .from(posts)
          .where(trashedPosts(before ? lt(posts.trashedAt, before) : undefined))
          .orderBy(posts.trashedAt, posts.id)
          .limit(limit)
      : await db
          .select({ id: pages.id })
          .from(pages)
          .where(trashedPages(before ? lt(pages.trashedAt, before) : undefined))
          .orderBy(pages.trashedAt, pages.id)
          .limit(limit);
  return rows.map((r) => r.id);
}

/**
 * Deletes the rows for good, with their revisions, guest links and guests' answers, in one batch. Translations and tag links go
 * with the row (`ON DELETE CASCADE`). Both statements check "is in the trash", so a live row, or
 * one restored a moment ago, loses nothing. Returns the ids that went.
 */
export async function deleteTrashed(db: Db, kind: TrashKind, ids: readonly string[]): Promise<string[]> {
  if (ids.length === 0) return [];
  const list = [...ids];
  const inTrash =
    kind === "post"
      ? db
          .select({ id: posts.id })
          .from(posts)
          .where(trashedPosts(inArray(posts.id, list)))
      : db
          .select({ id: pages.id })
          .from(pages)
          .where(trashedPages(inArray(pages.id, list)));
  const history = db
    .delete(revisions)
    .where(and(eq(revisions.entityType, kind), inArray(revisions.entityId, inTrash)));
  const rows =
    kind === "post"
      ? db
          .delete(posts)
          .where(trashedPosts(inArray(posts.id, list)))
          .returning({ id: posts.id })
      : db
          .delete(pages)
          .where(trashedPages(inArray(pages.id, list)))
          .returning({ id: pages.id });
  const guestData = deleteGuestDataOf(db, kind, inTrash);
  const [, , , deleted] = await runBatch(db, [history, ...guestData, rows]);
  return (deleted as { id: string }[]).map((r) => r.id);
}
