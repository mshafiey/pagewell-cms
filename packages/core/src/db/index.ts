// The database: the `Db` port, the batch helpers, the core tables, the migration runner and
// the core migrations, and a driver for synchronous SQLite connections.
export {
  type BatchStatement,
  batchGuard,
  batchGuardWith,
  type Db,
  guardedUpdatedAt,
  inIds,
  runBatch,
  runGuarded,
  type Schema,
} from "./db.js";
export {
  type MigrateOptions,
  type Migration,
  migrate,
  migrationScript,
  pendingMigrations,
} from "./migrate.js";
export { coreMigrations } from "./migrations.gen.js";
export * from "./schema/index.js";
export * as schema from "./schema/index.js";
export { type SqlValue, type SyncSqlite, syncSqliteDb } from "./sync-sqlite.js";
