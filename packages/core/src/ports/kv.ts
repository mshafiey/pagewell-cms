import { type Clock, clockMs, systemClock } from "./clock.js";

/**
 * Port for short-lived keys (sign-in codes, one-time links, a settings cache). Values must
 * survive a restart and be shared by every process of a site, so an adapter never keeps them
 * in memory only.
 */
export type Kv = {
  get(key: string): Promise<string | null>;
  /** `expirationTtl` in seconds, at least 60 (the smallest TTL some stores accept). */
  put(key: string, value: string, options?: { expirationTtl: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

export const MIN_KV_TTL_SECONDS = 60;

/** Test fake: honours TTLs against the given clock and counts reads and writes (some stores cap writes a day). */
export type MemoryKv = Kv & {
  readonly data: ReadonlyMap<string, { value: string; expiresAt?: number }>;
  readonly stats: { reads: number; writes: number };
};

export function memoryKv(clock: Clock = systemClock): MemoryKv {
  const data = new Map<string, { value: string; expiresAt?: number }>();
  const stats = { reads: 0, writes: 0 };
  return {
    data,
    stats,
    async get(key) {
      stats.reads++;
      const entry = data.get(key);
      if (!entry) return null;
      if (entry.expiresAt !== undefined && entry.expiresAt <= clockMs(clock)) {
        data.delete(key);
        return null;
      }
      return entry.value;
    },
    async put(key, value, options) {
      const ttl = options?.expirationTtl;
      if (ttl !== undefined && !(ttl >= MIN_KV_TTL_SECONDS)) {
        throw new RangeError(`expirationTtl must be at least ${MIN_KV_TTL_SECONDS} seconds`);
      }
      stats.writes++;
      data.set(key, ttl === undefined ? { value } : { value, expiresAt: clockMs(clock) + ttl * 1000 });
    },
    async delete(key) {
      data.delete(key);
    },
  };
}
