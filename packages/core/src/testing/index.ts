// Test helpers that need Node: an in-memory database with the core migrations applied, and
// `Deps` built from fakes. Not for production code. `node:sqlite` is looked up at run time, so
// core keeps no static platform import (ADR 0004, 0015).
import type { Db } from "../db/db.js";
import { migrate } from "../db/migrate.js";
import { coreMigrations } from "../db/migrations.gen.js";
import { type SyncSqlite, syncSqliteDb } from "../db/sync-sqlite.js";
import type { Deps } from "../deps.js";
import { createHooks } from "../hooks.js";
import { createLogger } from "../logger.js";
import { type FixedClock, fixedClock } from "../ports/clock.js";
import { globalFetch } from "../ports/fetch.js";
import { seqIds } from "../ports/ids.js";
import { type MemoryKv, memoryKv } from "../ports/kv.js";
import { type LogEntry, memoryLogSink } from "../ports/log-sink.js";
import type { CoreConfig } from "../ports/platform.js";
import { type MemoryStorage, memoryStorage } from "../ports/storage.js";

type NodeSqlite = { DatabaseSync: new (path: string) => SyncSqlite };
type NodeProcess = { getBuiltinModule?(id: string): unknown };

function openMemorySqlite(): SyncSqlite {
  const nodeProcess = (globalThis as { process?: NodeProcess }).process;
  const sqlite = nodeProcess?.getBuiltinModule?.("node:sqlite") as NodeSqlite | undefined;
  if (!sqlite) throw new Error("createTestDb needs Node 22.13 or newer (node:sqlite)");
  return new sqlite.DatabaseSync(":memory:");
}

export type TestDbOptions = {
  /** Called with the SQL of every statement run after the migrations, batch parts included. */
  onQuery?(sql: string): void;
};

/** A fresh in-memory database with every core table, foreign keys on, as a new site has it. */
export async function createTestDb(options: TestDbOptions = {}): Promise<Db> {
  const conn = openMemorySqlite();
  conn.exec("PRAGMA foreign_keys = ON");
  let migrated = false;
  const counted: SyncSqlite = {
    exec: (sql) => conn.exec(sql),
    prepare: (sql) => {
      if (migrated) options.onQuery?.(sql);
      return conn.prepare(sql);
    },
  };
  const db = syncSqliteDb(counted);
  await migrate(db, coreMigrations);
  migrated = true;
  return db;
}

export type TestDeps = {
  deps: Deps;
  clock: FixedClock;
  kv: MemoryKv;
  storage: MemoryStorage;
  /** SQL of each query since the database was made. Empty it (`length = 0`) before a request. */
  queries: string[];
  logs: readonly LogEntry[];
};

/** `Deps` for service tests: a fresh database, a fixed clock, sequential ids and in-memory fakes. */
export async function createTestDeps(config: Partial<CoreConfig> = {}): Promise<TestDeps> {
  const queries: string[] = [];
  const db = await createTestDb({ onQuery: (sql) => queries.push(sql) });
  const clock = fixedClock();
  const kv = memoryKv(clock);
  const storage = memoryStorage({ clock });
  const { sink, entries } = memoryLogSink();
  const log = createLogger("test", sink);
  const fullConfig: CoreConfig = {
    env: "test",
    adminOrigin: "https://admin.example.test",
    authSecret: "test-secret-not-for-production-use",
    ...config,
  };
  const deps: Deps = {
    db,
    kv,
    storage,
    fetch: globalFetch,
    clock,
    ids: seqIds(),
    config: fullConfig,
    hooks: createHooks(log),
    log,
  };
  return { deps, clock, kv, storage, queries, logs: entries };
}

export { DB_CONTRACT, type DbContractCheck } from "./db-contract.js";
