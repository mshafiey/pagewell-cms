import type { Db } from "@pagewell/core/db";
import { schema } from "@pagewell/core/db";
import { drizzle } from "drizzle-orm/d1";
import type { D1Database } from "./bindings.js";

/** What a batch item gives the driver: Drizzle's (internal) prepare step, as core's own driver uses it. */
type BatchPart = {
  _prepare(): {
    getQuery(): { sql: string; params: unknown[] };
    mapResult(result: unknown, isFromBatch?: boolean): unknown;
  };
};

type Statement = { bind(...values: unknown[]): unknown };
type Client = { prepare(sql: string): Statement; batch(statements: unknown[]): Promise<unknown[]> };

/**
 * The `Db` port over a D1 binding. A D1 batch runs as one transaction, as the port requires.
 * Drizzle's own D1 batch cannot hold a raw statement with bound values (`db.run(sql\`…${x}\`)`, used
 * by the migration runner), so every statement is prepared and bound here from its built query.
 */
export function d1Db(binding: D1Database): Db {
  const db = drizzle(binding as never, { schema }) as unknown as Db;
  const client = binding as unknown as Client;
  const batch = async (queries: readonly BatchPart[]) => {
    const prepared = queries.map((query) => query._prepare());
    const statements = prepared.map((p) => {
      const { sql, params } = p.getQuery();
      return client.prepare(sql).bind(...params);
    });
    const results = await client.batch(statements);
    return results.map((result, i) => prepared[i]?.mapResult(result, true));
  };
  return Object.assign(db, { batch }) as Db;
}
