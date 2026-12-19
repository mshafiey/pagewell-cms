import { type AnyColumn, type SQL, sql } from "drizzle-orm";
import type { BatchItem, BatchResponse } from "drizzle-orm/batch";
import type { BaseSQLiteDatabase } from "drizzle-orm/sqlite-core";
import type * as schema from "./schema/index.js";

export type Schema = typeof schema;
export type BatchStatement = BatchItem<"sqlite">;

/**
 * The database port: a Drizzle SQLite database with an all-or-nothing `batch`.
 * - `batch` runs its statements in order in one transaction and returns each result; if one
 *   fails, nothing is written and the error is thrown.
 * - There are no interactive transactions (`db.transaction(…)`): some platforms have none.
 * - What `run` returns differs per driver, so code reads changed rows with `RETURNING`.
 */
export type Db = BaseSQLiteDatabase<"async", unknown, Schema> & {
  batch<U extends BatchStatement, T extends Readonly<[U, ...U[]]>>(batch: T): Promise<BatchResponse<T>>;
};

type Batch = [BatchStatement, ...BatchStatement[]];

/** Runs statements in one batch (one round trip, all or nothing). Needs at least one statement. */
export const runBatch = (db: Db, statements: readonly BatchStatement[]) => {
  if (statements.length === 0) throw new RangeError("a batch needs at least one statement");
  return db.batch(statements as Batch);
};

/**
 * A batch's first statement: `json('guard')` raises "malformed JSON" when `condition` is false,
 * so the whole batch rolls back. It re-checks, inside the transaction, what the service read before.
 */
export const batchGuard = (db: Db, condition: SQL) =>
  db.run(sql`SELECT json(CASE WHEN ${condition} THEN '1' ELSE 'guard' END)`);

/** `batchGuard` with bound values in the condition: some drivers cannot batch a raw statement with parameters. */
export const batchGuardWith = (db: Db, condition: SQL) =>
  db.select({ ok: sql`json(CASE WHEN ${condition} THEN '1' ELSE 'guard' END)` }).from(sql`(SELECT 1)`);

/** `column IN (ids)` as one bound value: some platforms bind at most 100 values per query. */
export const inIds = (column: AnyColumn, ids: readonly string[]): SQL =>
  sql`${column} IN (SELECT value FROM json_each(${JSON.stringify(ids)}))`;

/**
 * The new `updated_at` of a guarded content write: when the row no longer has the status and
 * `updated_at` the service read, `json('guard')` raises and the batch rolls back. No extra statement.
 */
export const guardedUpdatedAt = (seen: { status: string; updatedAt: string }, next: string) =>
  sql`CASE WHEN status = ${seen.status} AND updated_at = ${seen.updatedAt} THEN ${next} ELSE json('guard') END`;

/** True when the error is a batch guard stopping the batch (every tested driver says "malformed JSON"). */
export function isGuardError(error: unknown): boolean {
  const cause = (error as { cause?: unknown } | null)?.cause;
  return `${error} ${cause ?? ""}`.includes("malformed JSON");
}

/** Runs a guarded batch: false when a guard stopped it (nothing was written). */
export async function runGuarded(db: Db, statements: readonly BatchStatement[]): Promise<boolean> {
  try {
    await runBatch(db, statements);
    return true;
  } catch (error) {
    if (isGuardError(error)) return false;
    throw error;
  }
}
