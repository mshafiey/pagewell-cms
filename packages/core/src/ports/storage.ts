import { type Clock, systemClock } from "./clock.js";

/** Port for file storage (media, backups). Adapters fill it with a bucket or a folder on disk. */
export type Storage = {
  put(key: string, body: ArrayBuffer | ReadableStream, http: HttpMetadata): Promise<void>;
  get(key: string): Promise<StoredObject | null>;
  /** Deletes many keys in one call (an adapter may split them into batches). */
  delete(keys: string[]): Promise<void>;
  /** One page of keys under `prefix`, in key order; `cursor` is set while more pages follow. */
  list(prefix: string, cursor?: string): Promise<StoredPage>;
};

export type StoredObject = { body: ReadableStream | ArrayBuffer; contentType: string | undefined };

/** Response headers kept with the object, so whoever serves it never needs the database. */
export type HttpMetadata = { contentType: string; contentDisposition?: string; cacheControl?: string };

export type StoredPage = { objects: { key: string; uploaded: Date }[]; cursor?: string };

export type StoredFile = { body: ArrayBuffer; http: HttpMetadata; uploaded: Date };

/** Test fake: files in a `Map`, which the test can inspect. */
export type MemoryStorage = Storage & { readonly files: ReadonlyMap<string, StoredFile> };

const toBuffer = async (body: ArrayBuffer | ReadableStream) =>
  body instanceof ArrayBuffer ? body.slice(0) : new Response(body).arrayBuffer();

export function memoryStorage(options: { pageSize?: number; clock?: Clock } = {}): MemoryStorage {
  const { pageSize = 1000, clock = systemClock } = options;
  const files = new Map<string, StoredFile>();
  return {
    files,
    async put(key, body, http) {
      files.set(key, { body: await toBuffer(body), http: { ...http }, uploaded: new Date(clock.now()) });
    },
    async get(key) {
      const file = files.get(key);
      // A copy, so a caller cannot change what is stored.
      return file ? { body: file.body.slice(0), contentType: file.http.contentType } : null;
    },
    async delete(keys) {
      for (const key of keys) files.delete(key);
    },
    async list(prefix, cursor) {
      const keys = [...files.keys()].filter((k) => k.startsWith(prefix) && (!cursor || k > cursor)).sort();
      const page = keys.slice(0, pageSize);
      const objects = page.map((key) => ({ key, uploaded: (files.get(key) as StoredFile).uploaded }));
      const last = page.at(-1);
      return keys.length > pageSize && last ? { objects, cursor: last } : { objects };
    },
  };
}
