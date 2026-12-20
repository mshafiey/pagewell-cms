import type { Kv } from "@pagewell/core/ports";
import type { KVNamespace } from "./bindings.js";

/** The `Kv` port over Workers KV. The free plan allows 1,000 writes a day; core writes rarely. */
export function workersKv(namespace: KVNamespace): Kv {
  return {
    get: (key) => namespace.get(key),
    put: (key, value, options) => namespace.put(key, value, options),
    delete: (key) => namespace.delete(key),
  };
}
