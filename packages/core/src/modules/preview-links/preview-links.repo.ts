import type { PreviewLink, PreviewTargetKind } from "@pagewell/schemas";
import { and, asc, eq, gt, lte } from "drizzle-orm";
import { type BatchStatement, type Db, runBatch } from "../../db/db.js";
import { previewLinks } from "../../db/schema/index.js";

type Row = typeof previewLinks.$inferSelect;

const columns = {
  id: previewLinks.id,
  kind: previewLinks.kind,
  targetId: previewLinks.targetId,
  locale: previewLinks.locale,
  createdBy: previewLinks.createdBy,
  createdAt: previewLinks.createdAt,
  expiresAt: previewLinks.expiresAt,
};

/** A new link, and the links of every draft that ran out are dropped in the same batch. */
export function insertPreviewLink(db: Db, row: Row, also: readonly BatchStatement[]) {
  return runBatch(db, [
    db.delete(previewLinks).where(lte(previewLinks.expiresAt, row.createdAt)),
    db.insert(previewLinks).values(row),
    ...also,
  ]);
}

/** The link with this secret hash while it lasts. One indexed query. */
export async function findOpenLink(db: Db, tokenHash: string, now: string) {
  const [row] = await db
    .select({ ...columns, tokenHash: previewLinks.tokenHash })
    .from(previewLinks)
    .where(and(eq(previewLinks.tokenHash, tokenHash), gt(previewLinks.expiresAt, now)))
    .limit(1);
  return row;
}

export async function findLinkById(db: Db, id: string): Promise<PreviewLink | undefined> {
  const [row] = await db.select(columns).from(previewLinks).where(eq(previewLinks.id, id)).limit(1);
  return row as PreviewLink | undefined;
}

/** The links of one draft that still work, soonest to end first. */
export async function listOpenLinks(db: Db, kind: PreviewTargetKind, targetId: string, now: string) {
  const rows = await db
    .select(columns)
    .from(previewLinks)
    .where(
      and(eq(previewLinks.kind, kind), eq(previewLinks.targetId, targetId), gt(previewLinks.expiresAt, now)),
    )
    .orderBy(asc(previewLinks.expiresAt), asc(previewLinks.id));
  return rows as PreviewLink[];
}

export const deleteLink = (db: Db, id: string) => db.delete(previewLinks).where(eq(previewLinks.id, id));

/** Statement: every link of one draft ends (it went live, or is about to). */
export const deleteLinksOf = (db: Db, kind: PreviewTargetKind, targetId: string) =>
  db.delete(previewLinks).where(and(eq(previewLinks.kind, kind), eq(previewLinks.targetId, targetId)));
