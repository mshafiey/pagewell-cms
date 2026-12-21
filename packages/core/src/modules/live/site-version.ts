import { eq, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { siteVersion } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";

// Public page cache keys carry the site version: a bump makes every cached page stale at once.

/** The current site version. The baseline adds its one row; `1` if it is ever missing. One query. */
export async function readSiteVersion(deps: Pick<Deps, "db">): Promise<number> {
  const [row] = await deps.db
    .select({ version: siteVersion.version })
    .from(siteVersion)
    .where(eq(siteVersion.id, 1));
  return row?.version ?? 1;
}

/** The bump as a statement, to join a batch. */
export const siteVersionBump = (db: Db, now: string) =>
  db
    .update(siteVersion)
    .set({ version: sql`${siteVersion.version} + 1`, bumpedAt: now })
    .where(eq(siteVersion.id, 1));

/**
 * Bumps the site version after every event that changes what visitors see, so the next page
 * request misses the cache. Call once per request, next to `createDeps`. One query per change;
 * a failing bump is logged by the hooks bus, and the change itself is already saved.
 */
export function registerSiteVersion(deps: Pick<Deps, "db" | "clock" | "hooks">): void {
  const bump = async () => {
    await siteVersionBump(deps.db, deps.clock.now());
  };
  // A scheduled run (`by: "system"`) bumps once in its own batch; a bump per item would cost a
  // query each and break the run's query budget.
  deps.hooks.on("content:afterPublish", async ({ by }) => {
    if (by !== "system") await bump();
  });
  deps.hooks.on("site:changed", bump);
}
