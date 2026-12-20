import type { Storage } from "@pagewell/core/ports";
import type { R2Bucket } from "./bindings.js";

// R2 deletes at most 1,000 keys in one call.
const DELETE_MAX = 1000;

/** The `Storage` port over an R2 bucket. */
export function r2Storage(bucket: R2Bucket): Storage {
  return {
    async put(key, body, http) {
      await bucket.put(key, body, { httpMetadata: http });
    },
    async get(key) {
      const object = await bucket.get(key);
      return object ? { body: object.body, contentType: object.httpMetadata?.contentType } : null;
    },
    async delete(keys) {
      for (let i = 0; i < keys.length; i += DELETE_MAX) await bucket.delete(keys.slice(i, i + DELETE_MAX));
    },
    async list(prefix, cursor) {
      const page = await bucket.list({ prefix, ...(cursor && { cursor }) });
      const objects = page.objects.map((o) => ({ key: o.key, uploaded: o.uploaded }));
      return page.truncated && page.cursor ? { objects, cursor: page.cursor } : { objects };
    },
  };
}
