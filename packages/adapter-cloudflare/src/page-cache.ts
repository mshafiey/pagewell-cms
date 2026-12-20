import type { PageCache } from "@pagewell/core/ports";
import type { EdgeCache } from "./bindings.js";

/** The `PageCache` port over the edge cache. It is per data center: a purge reaches only the one it runs in. */
export function edgePageCache(cache: EdgeCache): PageCache {
  return { match: (key) => cache.match(key), put: (key, res) => cache.put(key, res) };
}
