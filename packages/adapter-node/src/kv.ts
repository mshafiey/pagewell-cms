import type { DatabaseSync } from "node:sqlite";
import { type Clock, clockMs, type Kv, MIN_KV_TTL_SECONDS } from "@pagewell/core/ports";

const SWEEP_EVERY = 100;

/**
 * `Kv` in a table of the site's SQLite file: shared by every process of the site and kept across
 * restarts. The table belongs to this adapter, not to core's migrations.
 */
export function sqliteKv(conn: DatabaseSync, clock: Clock): Kv {
  conn.exec(
    "CREATE TABLE IF NOT EXISTS adapter_kv (key TEXT PRIMARY KEY, value TEXT NOT NULL, expires_at INTEGER)",
  );
  const read = conn.prepare("SELECT value, expires_at FROM adapter_kv WHERE key = ?");
  const write = conn.prepare(
    "INSERT INTO adapter_kv (key, value, expires_at) VALUES (?, ?, ?) " +
      "ON CONFLICT (key) DO UPDATE SET value = excluded.value, expires_at = excluded.expires_at",
  );
  const remove = conn.prepare("DELETE FROM adapter_kv WHERE key = ?");
  const sweep = conn.prepare("DELETE FROM adapter_kv WHERE expires_at <= ?");
  let writes = 0;
  return {
    async get(key) {
      const row = read.get(key) as { value: string; expires_at: number | null } | undefined;
      if (!row) return null;
      if (row.expires_at !== null && row.expires_at <= clockMs(clock)) {
        remove.run(key);
        return null;
      }
      return row.value;
    },
    async put(key, value, options) {
      const ttl = options?.expirationTtl;
      if (ttl !== undefined && !(ttl >= MIN_KV_TTL_SECONDS)) {
        throw new RangeError(`expirationTtl must be at least ${MIN_KV_TTL_SECONDS} seconds`);
      }
      const now = clockMs(clock);
      write.run(key, value, ttl === undefined ? null : now + ttl * 1000);
      // Keys nobody reads again (an unused sign-in code) are dropped now and then.
      if (++writes % SWEEP_EVERY === 0) sweep.run(now);
    },
    async delete(key) {
      remove.run(key);
    },
  };
}
