import type { Redirect } from "@pagewell/schemas";
import { asc, eq, gt } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { redirects } from "../../db/schema/index.js";

export const MAX_REDIRECTS = 2000;

const columns = {
  id: redirects.id,
  from: redirects.fromPath,
  to: redirects.toPath,
  status: redirects.status,
  createdAt: redirects.createdAt,
};

export async function listRedirectRows(db: Db, limit: number, afterId?: string): Promise<Redirect[]> {
  return db
    .select(columns)
    .from(redirects)
    .where(afterId ? gt(redirects.id, afterId) : undefined)
    .orderBy(asc(redirects.id))
    .limit(limit);
}

export async function findRedirect(db: Db, id: string): Promise<Redirect | undefined> {
  const [row] = await db.select(columns).from(redirects).where(eq(redirects.id, id));
  return row;
}

/** Every `from → to` pair (capped), for loop detection. */
export async function loadRedirectMap(db: Db): Promise<Map<string, string>> {
  const rows = await db
    .select({ from: redirects.fromPath, to: redirects.toPath })
    .from(redirects)
    .limit(MAX_REDIRECTS + 1);
  return new Map(rows.map((r) => [r.from, r.to]));
}

/** False when `from` already has a redirect (unique index). */
export async function insertRedirect(db: Db, r: Redirect): Promise<boolean> {
  const rows = await db
    .insert(redirects)
    .values({ id: r.id, fromPath: r.from, toPath: r.to, status: r.status, createdAt: r.createdAt })
    .onConflictDoNothing()
    .returning({ id: redirects.id });
  return rows.length > 0;
}

export async function updateRedirectRow(db: Db, id: string, to: string, status: 301 | 302) {
  await db.update(redirects).set({ toPath: to, status }).where(eq(redirects.id, id));
}

export async function deleteRedirectRow(db: Db, id: string) {
  await db.delete(redirects).where(eq(redirects.id, id));
}
