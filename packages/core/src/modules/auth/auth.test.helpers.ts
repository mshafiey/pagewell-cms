// Test only: `Deps` over a fresh in-memory database with a clock the test can move, plus users.
import type { Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { auditLog, userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { createTestDeps } from "../../testing/index.js";

/** The server secret `createTestDeps` uses. */
export const SECRET = "test-secret-not-for-production-use";
export const T0 = "2026-01-01T00:00:00.000Z";
export const USER = {
  id: "01JC00000000000000000000U1",
  username: "writer",
  email: "writer@example.test",
  displayName: "Writer",
};

export async function addUser(
  deps: Deps,
  user: { id: string; username: string; email?: string | null; displayName?: string },
  role: Role = "editor",
) {
  const { id, username, email = null, displayName = username } = user;
  await deps.db.insert(users).values({ id, username, email, displayName, createdAt: T0 });
  await deps.db.insert(userRoles).values({ userId: id, roleId: role });
}

/** Test deps at `T0` with one active editor (`USER`). */
export async function createAuthTestEnv() {
  const env = await createTestDeps();
  env.clock.set(T0);
  await addUser(env.deps, USER);
  return env;
}

export const audited = (deps: Deps, action: string) =>
  deps.db.select().from(auditLog).where(eq(auditLog.action, action));

/** `USER` acting as themself. */
export const PERSON = { type: "user" as const, userId: USER.id, role: "editor" as const };
/** `USER`'s session, signed in just now (fresh). */
export const freshSession = (deps: Deps) => ({
  userId: USER.id,
  username: USER.username,
  email: USER.email,
  createdAt: deps.clock.now(),
});

/** Any actor's session, signed in just now: for the services that give other people access. */
export const freshFor = (deps: Deps, actor: { userId: string }) => ({
  userId: actor.userId,
  createdAt: deps.clock.now(),
});
