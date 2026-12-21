import { and, eq, gt, gte, or, type SQL } from "drizzle-orm";
import type { SQLiteColumn } from "drizzle-orm/sqlite-core";

// Keyset paging in time order, oldest first: a page starts at a time, or after a `<time>|<id>` cursor.

/** Where a page starts: at a time (`since`, inclusive), or after a cursor (exclusive). */
export type KeysetStart = { since?: string | undefined; cursor?: string | undefined };

/** The rows at or after `start`, by the time column `at` and then the id. */
export function keysetAfter(at: SQLiteColumn, id: SQLiteColumn, start: KeysetStart): SQL | undefined {
  if (start.since) return gte(at, start.since);
  const [time, last] = start.cursor?.split("|") ?? [];
  return time && last ? or(gt(at, time), and(eq(at, time), gt(id, last))) : undefined;
}

/** The cursor that continues after the row with this time and id. */
export const keysetCursor = (time: string, id: string) => `${time}|${id}`;
