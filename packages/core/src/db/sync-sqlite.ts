import {
  createTableRelationsHelpers,
  type ExtractTablesWithRelations,
  extractTablesRelationalConfig,
  NoopLogger,
  type Query,
  type RelationalSchemaConfig,
} from "drizzle-orm";
import { NoopCache } from "drizzle-orm/cache/core";
import { SQLiteAsyncDialect } from "drizzle-orm/sqlite-core";
import {
  type PreparedQueryConfig,
  RemotePreparedQuery,
  SQLiteRemoteSession,
  SqliteRemoteDatabase,
} from "drizzle-orm/sqlite-proxy";
import type { BatchStatement, Db } from "./db.js";
import * as schema from "./schema/index.js";

/** A value SQLite can bind. */
export type SqlValue = null | number | bigint | string | Uint8Array;

/**
 * The parts of a synchronous SQLite connection this driver uses. `DatabaseSync` from
 * `node:sqlite` has this shape; core names no platform type (ADR 0004).
 */
export type SyncSqlite = {
  exec(sql: string): void;
  prepare(sql: string): {
    run(...params: SqlValue[]): unknown;
    all(...params: SqlValue[]): unknown[];
    /** Rows as arrays, so columns with the same name in a join stay apart. */
    setReturnArrays?(enabled: boolean): void;
  };
};

type Method = "run" | "all" | "values" | "get";
/** A built query; `arrays` is true when Drizzle maps the rows by position (typed selects). */
type Item = { sql: string; params: unknown[]; method: Method; arrays?: boolean };

type Relations = ExtractTablesWithRelations<typeof schema>;

function execute(conn: SyncSqlite, { sql, params, method, arrays }: Item): { rows: unknown[] } {
  const statement = conn.prepare(sql);
  const values = params as SqlValue[];
  if (method === "run") {
    statement.run(...values);
    return { rows: [] };
  }
  const asArrays = arrays || method === "values";
  if (asArrays && !statement.setReturnArrays) {
    throw new Error(
      "SQLite rows as arrays need StatementSync.setReturnArrays (a recent Node 22, or Node 24)",
    );
  }
  statement.setReturnArrays?.(asArrays);
  const rows = statement.all(...values);
  // Drizzle's proxy protocol: `get` passes the one row (or undefined) in `rows`.
  return { rows: method === "get" ? (rows[0] as unknown[]) : rows };
}

/** Some errors end the transaction inside SQLite already; the first error is the one to report. */
function rollback(conn: SyncSqlite) {
  try {
    conn.exec("ROLLBACK");
  } catch {
    // no transaction left to roll back
  }
}

/** Runs the items in one transaction: all or nothing. Sync, so no other query runs in between. */
function executeBatch(conn: SyncSqlite, items: readonly Item[]) {
  conn.exec("BEGIN");
  try {
    const results = items.map((item) => execute(conn, item));
    conn.exec("COMMIT");
    return results;
  } catch (error) {
    rollback(conn);
    throw error;
  }
}

/** What a batch item gives the session: Drizzle's (internal) prepare step. */
type BatchPart = {
  _prepare(): { getQuery(): Item; mapResult(result: unknown, isFromBatch?: boolean): unknown };
};

// Drizzle's proxy driver hands every query to one callback, so it cannot tell a typed select
// (rows wanted as arrays) from raw `db.all(sql)` (rows wanted as objects, as on other drivers).
// This session marks each query, and runs batches itself so the mark reaches them too.
class SyncSqliteSession extends SQLiteRemoteSession<typeof schema, Relations> {
  readonly #conn: SyncSqlite;

  constructor(conn: SyncSqlite, dialect: SQLiteAsyncDialect, relations: RelationalSchemaConfig<Relations>) {
    const run = async (sql: string, params: unknown[], method: Method) =>
      execute(conn, { sql, params, method });
    super(run, dialect, relations);
    this.#conn = conn;
  }

  override prepareQuery<T extends Omit<PreparedQueryConfig, "run">>(
    ...[query, fields, method, arrayMode, mapper, metadata, cacheConfig]: Parameters<
      SQLiteRemoteSession<typeof schema, Relations>["prepareQuery"]
    >
  ) {
    const arrays = Boolean(fields || mapper);
    const item: Query & { arrays: boolean } = { ...query, arrays };
    const conn = this.#conn;
    const run = async (sql: string, params: unknown[], m: Method) =>
      execute(conn, { sql, params, method: m, arrays });
    return new RemotePreparedQuery<T>(
      run,
      item,
      new NoopLogger(),
      new NoopCache(),
      metadata,
      cacheConfig,
      fields,
      method,
      arrayMode,
      mapper,
    );
  }

  /** Some platforms have no interactive transactions, so no driver offers them (ADR 0015). */
  override async transaction(): Promise<never> {
    throw new Error("Interactive transactions are not supported: write with one db.batch");
  }

  override async batch(queries: readonly BatchStatement[]): Promise<unknown[]> {
    const prepared = queries.map((query) => (query as unknown as BatchPart)._prepare());
    const results = executeBatch(
      this.#conn,
      prepared.map((p) => p.getQuery()),
    );
    return results.map((result, i) => prepared[i]?.mapResult(result, true));
  }
}

/** A `Db` over a synchronous SQLite connection. The caller opens it and sets its pragmas. */
export function syncSqliteDb(conn: SyncSqlite): Db {
  const dialect = new SQLiteAsyncDialect();
  const { tables, tableNamesMap } = extractTablesRelationalConfig(schema, createTableRelationsHelpers);
  const relations = { fullSchema: schema, schema: tables as Relations, tableNamesMap };
  const session = new SyncSqliteSession(conn, dialect, relations);
  const db: Db = new SqliteRemoteDatabase("async", dialect, session, relations);
  return db;
}
