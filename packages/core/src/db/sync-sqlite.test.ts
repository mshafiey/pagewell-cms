import { sql } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { users } from "./schema/index.js";
import { type SyncSqlite, syncSqliteDb } from "./sync-sqlite.js";

/** A connection without `setReturnArrays`, as on Node versions before it existed. */
function oldConnection(log: string[]): SyncSqlite {
  return {
    exec: (statement) => {
      log.push(statement);
    },
    prepare: () => ({ run: () => undefined, all: () => [{ n: 1 }] }),
  };
}

describe("syncSqliteDb", () => {
  it("explains what is missing when rows cannot come as arrays", async () => {
    const db = syncSqliteDb(oldConnection([]));
    const error: unknown = await db
      .select()
      .from(users)
      .catch((e: unknown) => e);
    expect(String((error as { cause?: unknown }).cause)).toContain("setReturnArrays");
    expect(await db.all(sql`SELECT 1 AS n`)).toEqual([{ n: 1 }]);
  });

  it("rolls the transaction back when a batch statement fails", async () => {
    const log: string[] = [];
    const db = syncSqliteDb(oldConnection(log));
    await expect(db.batch([db.run(sql`SELECT 1`), db.select().from(users)])).rejects.toThrow();
    expect(log).toEqual(["BEGIN", "ROLLBACK"]);
  });
});
