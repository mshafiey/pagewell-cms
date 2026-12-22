import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import type { Actor } from "../actor.js";
import { auditLog, users } from "../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../testing/index.js";

// Test-only helpers for the post and page modules.

export const USER = "01J00000000000000000000001";
export const OTHER = "01J00000000000000000000002";

export const as = (role: Role, userId = USER): Actor => ({ type: "user", userId, role });
export const aiAs = (role: Role = "editor", userId = USER): Actor => ({
  type: "ai",
  userId,
  role,
  clientId: "c",
});

/** Test deps with two people; the query log starts empty. */
export async function contentTestDeps(): Promise<TestDeps> {
  const t = await createTestDeps();
  const createdAt = t.clock.now();
  await t.deps.db.insert(users).values([
    { id: USER, username: "one", displayName: "One", createdAt },
    { id: OTHER, username: "two", displayName: "Two", createdAt },
  ]);
  t.queries.length = 0;
  return t;
}

export const auditRows = (t: TestDeps, action: string) =>
  t.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

/** Runs `change` once, just before the next batch: another request writing between read and write. */
export function meanwhile(t: TestDeps, change: () => Promise<unknown>) {
  const batch = t.deps.db.batch.bind(t.deps.db);
  t.deps.db.batch = (async (statements: Parameters<typeof batch>[0]) => {
    t.deps.db.batch = batch;
    await change();
    return batch(statements);
  }) as unknown as typeof batch;
}

/** Records the content and site-changed hook events, in order. */
export function recordEvents(t: TestDeps): string[] {
  const seen: string[] = [];
  for (const event of ["content:afterChange", "content:afterPublish", "site:changed"] as const) {
    t.deps.hooks.on(event, () => void seen.push(event));
  }
  return seen;
}

/** Runs `fn` and returns the newest audit row with `action` it wrote; fails when there is none. */
export async function expectAudited(t: TestDeps, action: string, fn: () => Promise<unknown>) {
  const before = (await auditRows(t, action)).length;
  await fn();
  const rows = await auditRows(t, action);
  if (rows.length <= before) throw new Error(`No audit row "${action}"`);
  return rows.at(-1) as (typeof rows)[number];
}
