import type { DatabaseSync } from "node:sqlite";
import { coreMigrations, type Db, migrate, syncSqliteDb } from "@pagewell/core/db";

type NodeSqlite = typeof import("node:sqlite");

const SQLITE_WARNING = "SQLite is an experimental feature";

/**
 * Loads `node:sqlite` without its "experimental" warning on every start; any other warning still shows.
 * Loaded at run time, so the warning can be filtered before the module prints it.
 */
function loadSqlite(): NodeSqlite {
  const emit = process.emitWarning;
  process.emitWarning = ((warning: string | Error, ...rest: unknown[]) => {
    const text = typeof warning === "string" ? warning : warning.message;
    if (!text.startsWith(SQLITE_WARNING))
      (emit as (...args: unknown[]) => void).call(process, warning, ...rest);
  }) as typeof process.emitWarning;
  try {
    return process.getBuiltinModule("node:sqlite") as NodeSqlite;
  } finally {
    process.emitWarning = emit;
  }
}

export type OpenDatabase = { conn: DatabaseSync; db: Db };

/**
 * Opens (or makes) the site's SQLite file and applies the pending core migrations. WAL lets readers
 * work while one writer writes; the busy timeout waits for a lock instead of failing at once.
 */
export async function openDatabase(file: string): Promise<OpenDatabase> {
  const { DatabaseSync } = loadSqlite();
  const conn = new DatabaseSync(file);
  conn.exec("PRAGMA journal_mode = WAL");
  conn.exec("PRAGMA synchronous = NORMAL");
  conn.exec("PRAGMA foreign_keys = ON");
  conn.exec("PRAGMA busy_timeout = 5000");
  const db = syncSqliteDb(conn);
  await migrate(db, coreMigrations);
  return { conn, db };
}
