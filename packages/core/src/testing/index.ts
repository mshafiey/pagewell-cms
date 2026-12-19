// Test helpers that need Node: an in-memory database with the core migrations applied.
// Not for production code. `node:sqlite` is looked up at run time, so core keeps no static
// platform import (ADR 0004, 0015).
import type { Db } from "../db/db.js";
import { migrate } from "../db/migrate.js";
import { coreMigrations } from "../db/migrations.gen.js";
import { type SyncSqlite, syncSqliteDb } from "../db/sync-sqlite.js";

type NodeSqlite = { DatabaseSync: new (path: string) => SyncSqlite };
type NodeProcess = { getBuiltinModule?(id: string): unknown };

function openMemorySqlite(): SyncSqlite {
  const nodeProcess = (globalThis as { process?: NodeProcess }).process;
  const sqlite = nodeProcess?.getBuiltinModule?.("node:sqlite") as NodeSqlite | undefined;
  if (!sqlite) throw new Error("createTestDb needs Node 22.13 or newer (node:sqlite)");
  return new sqlite.DatabaseSync(":memory:");
}

/** A fresh in-memory database with every core table, foreign keys on, as a new site has it. */
export async function createTestDb(): Promise<Db> {
  const conn = openMemorySqlite();
  conn.exec("PRAGMA foreign_keys = ON");
  const db = syncSqliteDb(conn);
  await migrate(db, coreMigrations);
  return db;
}
