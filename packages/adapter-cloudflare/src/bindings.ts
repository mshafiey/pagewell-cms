// The parts of the Workers runtime this adapter uses, typed by hand: only the members called here,
// so the package needs no Workers type package and the real bindings fit these shapes.

/** A D1 database binding. Drizzle's D1 driver calls it; this adapter never does directly. */
export type D1Database = {
  prepare(query: string): unknown;
  batch(statements: unknown[]): Promise<unknown[]>;
  exec(query: string): Promise<unknown>;
};

export type R2Object = { key: string; uploaded: Date };

export type R2ObjectBody = { body: ReadableStream; httpMetadata?: { contentType?: string } };

export type R2Bucket = {
  put(
    key: string,
    value: ArrayBuffer | ReadableStream,
    options?: { httpMetadata?: { contentType?: string; contentDisposition?: string; cacheControl?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<R2ObjectBody | null>;
  delete(keys: string[]): Promise<void>;
  list(options: { prefix: string; cursor?: string; limit?: number }): Promise<{
    objects: R2Object[];
    truncated: boolean;
    cursor?: string;
  }>;
};

export type KVNamespace = {
  get(key: string): Promise<string | null>;
  put(key: string, value: string, options?: { expirationTtl?: number }): Promise<void>;
  delete(key: string): Promise<void>;
};

/** One step of the Images binding: an image that can still be changed, or written out. */
export type ImageTransformer = {
  transform(options: { width?: number; fit?: "scale-down" }): ImageTransformer;
  output(options: { format: string; quality?: number }): Promise<{ response(): Response }>;
};

/** The Images binding (`IMAGES`): resizes the bytes of a picture on Cloudflare's side. */
export type ImagesBinding = { input(stream: ReadableStream<Uint8Array>): ImageTransformer };

/** A rate-limit binding: its limit and period are set in the Wrangler config. */
export type RateLimitBinding = { limit(options: { key: string }): Promise<{ success: boolean }> };

/** The static assets binding (`ASSETS`). */
export type Fetcher = { fetch(request: Request): Promise<Response> };

/** The edge cache of one data center (`caches.default`). */
export type EdgeCache = {
  match(request: Request): Promise<Response | undefined>;
  put(request: Request, response: Response): Promise<void>;
};

export type ExecutionContext = { waitUntil(promise: Promise<unknown>): void };

export type ScheduledController = { cron: string; scheduledTime: number };
