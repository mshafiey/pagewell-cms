// Test-only: puts the rows of a backup (`tables.<name>`, column values as Drizzle read them) into a database.
import { getTableName, isTable, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import * as schema from "../../db/schema/index.js";

const tables = Object.values(schema).filter((value) => isTable(value));

/**
 * Replaces the rows of every named table in one batch. Foreign keys are checked at its end: a backup lists posts
 * before the media their covers point to. `add`: keeps the rows already there. An unknown table name throws.
 */
export async function restoreTables(db: Db, data: Record<string, unknown[]>, add = false) {
  const named = Object.entries(data).map(([name, rows]) => {
    const table = tables.find((t) => getTableName(t) === name);
    if (!table) throw new Error(`Unknown table ${name}`);
    return { table, rows };
  });
  await db.batch([
    db.run(sql`PRAGMA defer_foreign_keys = on`),
    ...(add ? [] : named.map(({ table }) => db.delete(table))),
    ...named.flatMap(({ table, rows }) => rows.map((row) => db.insert(table).values(row as never))),
  ] as never);
}
