import type { PostCounts } from "@pagewell/schemas";
import { and, eq, exists, type SQL, sql } from "drizzle-orm";
import type { Db } from "../db/db.js";
import { auditLog, type pages, type posts } from "../db/schema/index.js";

type EntryTable = typeof posts | typeof pages;

/** True when an AI assistant created or changed the entry (an audit row with `via_ai`). */
export function aiTouched(db: Db, table: EntryTable, targetType: "post" | "page"): SQL {
  return exists(
    db
      .select({ one: auditLog.id })
      .from(auditLog)
      .where(
        and(eq(auditLog.targetType, targetType), eq(auditLog.targetId, table.id), eq(auditLog.viaAi, true)),
      ),
  );
}

/**
 * Posts or pages per list tab, in one query: live entries per status, the trash, and the live drafts
 * an AI touched. `scope` narrows the rows (posts: `type = 'post'`).
 */
export async function countEntries(
  db: Db,
  table: EntryTable,
  targetType: "post" | "page",
  scope?: SQL,
): Promise<PostCounts> {
  const live = sql`${table.trashedAt} IS NULL`;
  const n = (cond: SQL) => sql<number>`coalesce(sum(CASE WHEN ${cond} THEN 1 ELSE 0 END), 0)`;
  const status = (s: string) => n(sql`${live} AND ${table.status} = ${s}`);
  const [row] = await db
    .select({
      draft: status("draft"),
      in_review: status("in_review"),
      scheduled: status("scheduled"),
      published: status("published"),
      trash: n(sql`${table.trashedAt} IS NOT NULL`),
      aiDraft: n(sql`${live} AND ${table.status} = 'draft' AND ${aiTouched(db, table, targetType)}`),
    })
    .from(table)
    .where(scope);
  return row ?? { draft: 0, in_review: 0, scheduled: 0, published: 0, trash: 0, aiDraft: 0 };
}
