import type { PostRevision } from "@pagewell/schemas";
import { and, desc, eq, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { revisions } from "../../db/schema/index.js";

const MAX_REVISIONS = 20;

export type RevisionType = "post" | "page";
/** `authorId` null = the product itself did it. */
type NewRevision = { id: string; authorId: string | null; viaAi: boolean; createdAt: string };

/** Statements for the save batch: snapshot of the entry before the change, then keep the last 20. */
export function revisionStatements(db: Db, type: RevisionType, before: { id: string }, rev: NewRevision) {
  const keep = sql`SELECT id FROM revisions WHERE entity_type = ${type} AND entity_id = ${before.id} ORDER BY created_at DESC, id DESC LIMIT ${MAX_REVISIONS}`;
  return [
    db.insert(revisions).values({ ...rev, entityType: type, entityId: before.id, snapshot: before }),
    db
      .delete(revisions)
      .where(
        and(
          eq(revisions.entityType, type),
          eq(revisions.entityId, before.id),
          sql`${revisions.id} NOT IN (${keep})`,
        ),
      ),
  ];
}

export async function listRevisionRows(db: Db, type: RevisionType, id: string): Promise<PostRevision[]> {
  return db
    .select({
      id: revisions.id,
      authorId: revisions.authorId,
      viaAi: revisions.viaAi,
      createdAt: revisions.createdAt,
    })
    .from(revisions)
    .where(and(eq(revisions.entityType, type), eq(revisions.entityId, id)))
    .orderBy(desc(revisions.createdAt), desc(revisions.id))
    .limit(MAX_REVISIONS);
}

export async function findRevisionSnapshot(db: Db, type: RevisionType, id: string, revisionId: string) {
  const [row] = await db
    .select({ snapshot: revisions.snapshot })
    .from(revisions)
    .where(and(eq(revisions.entityType, type), eq(revisions.entityId, id), eq(revisions.id, revisionId)))
    .limit(1);
  return row?.snapshot;
}
