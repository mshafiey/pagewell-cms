/**
 * Port for rendered public pages. Keys carry the site version, so a publish makes old entries
 * unreachable instead of deleting them. An adapter may pass a cache that keeps nothing.
 */
export type PageCache = {
  match(key: Request): Promise<Response | undefined>;
  put(key: Request, res: Response): Promise<void>;
};

/** Test fake: GET responses by URL, unbounded. */
export type MemoryPageCache = PageCache & { readonly entries: ReadonlyMap<string, Response> };

export function memoryPageCache(): MemoryPageCache {
  const entries = new Map<string, Response>();
  return {
    entries,
    async match(key) {
      if (key.method !== "GET") return undefined;
      return entries.get(key.url)?.clone();
    },
    async put(key, res) {
      // Same rule as the web Cache API: only GET requests can be stored.
      if (key.method !== "GET") throw new TypeError("only GET requests can be cached");
      entries.set(key.url, res.clone());
    },
  };
}
