import { fileURLToPath } from "node:url";
import { coreMigrations, migrationScript } from "@pagewell/core/db";
import { getPlatformProxy, unstable_splitSqlQuery } from "wrangler";
import type { EdgeCache, ExecutionContext } from "./bindings.js";
import type { CloudflareEnv } from "./env.js";

// Tests send nothing to Cloudflare.
process.env.WRANGLER_SEND_METRICS = "false";

const CONFIG = fileURLToPath(new URL("../test-site/wrangler.jsonc", import.meta.url));

/** Test-only secret: never used outside these tests. */
export const TEST_SECRET = "local-test-secret-0123456789-abcdefghij";

export type LocalSite = {
  env: CloudflareEnv;
  cache: EdgeCache;
  ctx: ExecutionContext & { settle(): Promise<void> };
  dispose(): Promise<void>;
};

/** Local bindings from Miniflare, in memory: a fresh D1, R2, KV and the test assets folder. */
export async function localSite(): Promise<LocalSite> {
  const proxy = await getPlatformProxy<Record<string, unknown>>({ configPath: CONFIG, persist: false });
  const env = { ...proxy.env, PAGEWELL_SECRET: TEST_SECRET } as CloudflareEnv;
  const tasks: Promise<unknown>[] = [];
  const ctx = {
    waitUntil: (task: Promise<unknown>) => void tasks.push(task),
    settle: async () => void (await Promise.all(tasks)),
  };
  return { env, cache: proxy.caches.default as unknown as EdgeCache, ctx, dispose: () => proxy.dispose() };
}

type Prepared = { bind(...values: unknown[]): unknown };
type RawD1 = { prepare(sql: string): Prepared; batch(statements: unknown[]): Promise<unknown> };

/** Applies the core migrations as `wrangler d1 migrations apply` does: each script split by Wrangler, as one batch. */
export async function applyCoreMigrations(env: CloudflareEnv): Promise<void> {
  const db = env.DB as unknown as RawD1;
  for (const migration of coreMigrations) {
    const statements = unstable_splitSqlQuery(await migrationScript(migration));
    await db.batch(statements.map((statement) => db.prepare(statement)));
  }
}
