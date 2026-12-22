import { sql } from "drizzle-orm";
import { type Clock, systemClock } from "../ports/clock.js";
import { type BatchStatement, type Db, runBatch } from "./db.js";

/** One migration: `id` sorts in apply order (`0001_add_x`); `sql` holds statements split by breakpoints. */
export type Migration = { readonly id: string; readonly sql: string };

export type MigrateOptions = {
  /** `core`, or the id of the plugin that owns the migrations. */
  scope?: string;
  clock?: Clock;
};

const byId = (a: Migration, b: Migration) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0);
/** The line between two statements of a migration: a database driver runs one statement at a time. */
export const BREAKPOINT = "--> statement-breakpoint";

const TRACKING_TABLE_SQL = `CREATE TABLE IF NOT EXISTS pw_migrations (
  scope TEXT NOT NULL,
  id TEXT NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (scope, id)
)`;
const TRACKING_TABLE = sql.raw(TRACKING_TABLE_SQL);

/** The statements of a migration file. Chunks that hold only comments are dropped. */
export function splitStatements(source: string): string[] {
  return source
    .split(BREAKPOINT)
    .map((chunk) => chunk.trim())
    .filter((chunk) => chunk.split("\n").some((line) => line.trim() !== "" && !line.trim().startsWith("--")));
}

/** SHA-256 (hex) of a migration's text, recorded so a released migration can never change silently. */
export async function migrationChecksum(source: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(source));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

function checkApplied(scope: string, known: readonly Migration[], applied: ReadonlyMap<string, string>) {
  const ids = new Set(known.map((m) => m.id));
  for (const id of applied.keys()) {
    if (!ids.has(id)) {
      throw new Error(`The database has migration ${scope}/${id}, which this version does not know.`);
    }
  }
}

/** The migrations of one scope not applied yet, in apply order, each with its checksum. */
async function pending(db: Db, migrations: readonly Migration[], scope: string) {
  const rows = await db.all<{ id: string; checksum: string }>(
    sql`SELECT id, checksum FROM pw_migrations WHERE scope = ${scope}`,
  );
  const applied = new Map(rows.map((r) => [r.id, r.checksum]));
  checkApplied(scope, migrations, applied);
  const todo: { migration: Migration; checksum: string }[] = [];
  for (const migration of [...migrations].sort(byId)) {
    const checksum = await migrationChecksum(migration.sql);
    const seen = applied.get(migration.id);
    if (seen === undefined) todo.push({ migration, checksum });
    else if (seen !== checksum)
      throw new Error(`Migration ${scope}/${migration.id} changed after it was applied.`);
  }
  return todo;
}

/**
 * Applies the pending migrations of one scope in id order and returns their ids. Each migration
 * runs as one batch together with its row in `pw_migrations`, so it applies fully or not at all.
 * A changed applied migration stops the run: released migrations are immutable (ADR 0011).
 */
export async function migrate(db: Db, migrations: readonly Migration[], options: MigrateOptions = {}) {
  const { scope = "core", clock = systemClock } = options;
  await db.run(TRACKING_TABLE);
  const done: string[] = [];
  for (const { migration, checksum } of await pending(db, migrations, scope)) {
    const statements: BatchStatement[] = splitStatements(migration.sql).map((s) => db.run(sql.raw(s)));
    statements.push(
      db.run(
        sql`INSERT INTO pw_migrations (scope, id, checksum, applied_at) VALUES (${scope}, ${migration.id}, ${checksum}, ${clock.now()})`,
      ),
    );
    await runBatch(db, statements);
    done.push(migration.id);
  }
  return done;
}

/**
 * The ids of the migrations of one scope not applied yet, without changing anything. For a platform
 * that applies migrations outside requests: a request only checks (one query).
 */
export async function pendingMigrations(db: Db, migrations: readonly Migration[], scope = "core") {
  const tracked = await db.get(
    sql`SELECT 1 AS ok FROM sqlite_master WHERE type = 'table' AND name = 'pw_migrations'`,
  );
  if (!tracked) return [...migrations].sort(byId).map((m) => m.id);
  return (await pending(db, migrations, scope)).map((p) => p.migration.id);
}

const quote = (text: string) => `'${text.replaceAll("'", "''")}'`;

/**
 * One migration as a plain SQL script for a tool that applies files (`wrangler d1 migrations apply`):
 * its statements, then its row in `pw_migrations`, so `migrate` and `pendingMigrations` see it as applied.
 */
export async function migrationScript(migration: Migration, scope = "core", appliedAt = systemClock.now()) {
  const checksum = await migrationChecksum(migration.sql);
  const row = [scope, migration.id, checksum, appliedAt].map(quote).join(", ");
  // The semicolon stands on its own line, so a comment at the end of a statement cannot swallow it.
  return [
    TRACKING_TABLE_SQL,
    ...splitStatements(migration.sql).map((s) => s.replace(/;\s*$/, "")),
    `INSERT INTO pw_migrations (scope, id, checksum, applied_at) VALUES (${row})`,
  ]
    .join("\n;\n")
    .concat("\n;\n");
}
