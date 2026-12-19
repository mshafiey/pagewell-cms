import type { PageCache } from "@pagewell/core/ports";

type Entry = { body: Uint8Array; status: number; headers: [string, string][] };

export type PageCacheLimits = {
  /** Most pages kept. Every unknown address can be a stored 404 page, so this caps memory. */
  maxEntries?: number;
  /** Most bytes of page bodies kept. */
  maxBytes?: number;
};

/**
 * Rendered pages in memory, per process. The least recently used page goes first once a limit is
 * reached, so a flood of unknown addresses (each a stored 404) cannot grow memory without end.
 */
export function lruPageCache(limits: PageCacheLimits = {}): PageCache & { readonly size: number } {
  const { maxEntries = 2000, maxBytes = 64 * 1024 * 1024 } = limits;
  // A `Map` keeps insertion order: re-inserting on a hit makes the first key the oldest.
  const entries = new Map<string, Entry>();
  let bytes = 0;
  const drop = (key: string) => {
    const entry = entries.get(key);
    if (!entry) return;
    bytes -= entry.body.byteLength;
    entries.delete(key);
  };
  return {
    get size() {
      return entries.size;
    },
    async match(key) {
      const entry = key.method === "GET" ? entries.get(key.url) : undefined;
      if (!entry) return undefined;
      entries.delete(key.url);
      entries.set(key.url, entry);
      return new Response(entry.body.slice(), { status: entry.status, headers: entry.headers });
    },
    async put(key, res) {
      if (key.method !== "GET") throw new TypeError("only GET requests can be cached");
      const body = new Uint8Array(await res.arrayBuffer());
      if (body.byteLength > maxBytes) return;
      drop(key.url);
      entries.set(key.url, { body, status: res.status, headers: [...res.headers] });
      bytes += body.byteLength;
      for (const oldest of entries.keys()) {
        if (entries.size <= maxEntries && bytes <= maxBytes) break;
        drop(oldest);
      }
    },
  };
}
