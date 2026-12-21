import type { AuditEntry, AuditListQuery } from "@pagewell/schemas";
import { and, desc, eq, gte, inArray, lt, lte, or } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { auditLog } from "../../db/schema/index.js";

export type AuditRow = typeof auditLog.$inferInsert;

/** One audit row; a statement, so a service can also put it in its batch. */
export const insertAuditRow = (db: Db, row: AuditRow) => db.insert(auditLog).values(row);

/** Hosted SQLite takes 100 bound values per statement and a row has 10. */
const ROWS_PER_INSERT = 9;

/** Batch statements: many audit rows in as few inserts as the bound-value limit allows. */
export function insertAuditRowsStatements(db: Db, rows: readonly AuditRow[]) {
  const out = [];
  for (let n = 0; n < rows.length; n += ROWS_PER_INSERT) {
    out.push(db.insert(auditLog).values(rows.slice(n, n + ROWS_PER_INSERT)));
  }
  return out;
}

/** Many audit rows in as few statements as the bound-value limit allows. */
export async function insertAuditRows(db: Db, rows: AuditRow[]): Promise<void> {
  for (const statement of insertAuditRowsStatements(db, rows)) await statement;
}

// Every column but the IP hash: it is for abuse checks, never shown in the admin.
const ENTRY_COLUMNS = {
  id: auditLog.id,
  actorType: auditLog.actorType,
  actorId: auditLog.actorId,
  action: auditLog.action,
  targetType: auditLog.targetType,
  targetId: auditLog.targetId,
  viaAi: auditLog.viaAi,
  meta: auditLog.meta,
  createdAt: auditLog.createdAt,
};

/** Keyset paging on (time, id): rows strictly after the cursor `<createdAt>|<id>`, newest first. */
function afterCursor(cursor: string | undefined) {
  const [at, id] = cursor?.split("|") ?? [];
  if (!at || !id) return undefined;
  return or(lt(auditLog.createdAt, at), and(eq(auditLog.createdAt, at), lt(auditLog.id, id)));
}

/** Newest first, filtered; up to `limit` rows. One query. */
export async function listAuditRows(db: Db, query: AuditListQuery, limit: number): Promise<AuditEntry[]> {
  const where = and(
    query.actorId ? eq(auditLog.actorId, query.actorId) : undefined,
    query.action ? eq(auditLog.action, query.action) : undefined,
    query.targetType ? eq(auditLog.targetType, query.targetType) : undefined,
    query.targetId ? eq(auditLog.targetId, query.targetId) : undefined,
    query.from ? gte(auditLog.createdAt, query.from) : undefined,
    query.to ? lte(auditLog.createdAt, query.to) : undefined,
    afterCursor(query.cursor),
  );
  return db
    .select(ENTRY_COLUMNS)
    .from(auditLog)
    .where(where)
    .orderBy(desc(auditLog.createdAt), desc(auditLog.id))
    .limit(limit);
}

/** Deletes rows older than the cutoff. A database trigger refuses any row inside one year. */
export async function deleteAuditBefore(db: Db, cutoff: string): Promise<number> {
  const rows = await db.delete(auditLog).where(lt(auditLog.createdAt, cutoff)).returning({ id: auditLog.id });
  return rows.length;
}

/**
 * Ids among `ids` that an AI client created (a `<type>.create` row marked via AI). A hint for the
 * AI's own view and for its own-upload rules; never a reason to give a person less. One query.
 */
export async function aiCreatedIds(db: Db, targetType: string, ids: readonly string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await db
    .select({ id: auditLog.targetId })
    .from(auditLog)
    .where(
      and(
        eq(auditLog.action, `${targetType}.create`),
        eq(auditLog.viaAi, true),
        eq(auditLog.targetType, targetType),
        inArray(auditLog.targetId, [...ids]),
      ),
    );
  return new Set(rows.flatMap((r) => (r.id ? [r.id] : [])));
}
