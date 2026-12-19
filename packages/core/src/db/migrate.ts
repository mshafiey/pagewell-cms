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
const BREAKPOINT = "--> statement-breakpoint";

const TRACKING_TABLE = sql`CREATE TABLE IF NOT EXISTS pw_migrations (
  scope TEXT NOT NULL,
  id TEXT NOT NULL,
  checksum TEXT NOT NULL,
  applied_at TEXT NOT NULL,
  PRIMARY KEY (scope, id)
)`;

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

/**
 * Applies the pending migrations of one scope in id order and returns their ids. Each migration
 * runs as one batch together with its row in `pw_migrations`, so it applies fully or not at all.
 * A changed applied migration stops the run: released migrations are immutable (ADR 0011).
 */
export async function migrate(db: Db, migrations: readonly Migration[], options: MigrateOptions = {}) {
  const { scope = "core", clock = systemClock } = options;
  await db.run(TRACKING_TABLE);
  const rows = await db.all<{ id: string; checksum: string }>(
    sql`SELECT id, checksum FROM pw_migrations WHERE scope = ${scope}`,
  );
  const applied = new Map(rows.map((r) => [r.id, r.checksum]));
  checkApplied(scope, migrations, applied);
  const done: string[] = [];
  for (const migration of [...migrations].sort(byId)) {
    const checksum = await migrationChecksum(migration.sql);
    const seen = applied.get(migration.id);
    if (seen !== undefined) {
      if (seen !== checksum)
        throw new Error(`Migration ${scope}/${migration.id} changed after it was applied.`);
      continue;
    }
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
