import { and, eq, type SQL, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { auditLog, userPasswords, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { revokeGrantRows } from "../oauth/oauth.repo.js";
import { hashPassword, verifyPassword } from "./password.js";
import { revokeAllSessions } from "./sessions.service.js";

// Password sign-in and password changes.

const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const wrongLogin = () => new AppError("unauthenticated", "Wrong username or password");

type Credential = {
  userId: string;
  hash: string | null;
  failedAttempts: number | null;
  lockedUntil: string | null;
};
/** Who a password belongs to: it must not be their username or email. */
export type PasswordOwner = { id: string; username: string; email: string | null };

/** The active user a typed login name means: an email when it has an `@`, else a username. */
export const byLoginName = (login: string): SQL =>
  login.includes("@") ? eq(users.email, login.toLowerCase()) : eq(users.username, login.toLowerCase());

async function findCredential(deps: Deps, where: SQL): Promise<Credential | undefined> {
  const [row] = await deps.db
    .select({
      userId: users.id,
      hash: userPasswords.hash,
      failedAttempts: userPasswords.failedAttempts,
      lockedUntil: userPasswords.lockedUntil,
    })
    .from(users)
    .leftJoin(userPasswords, eq(userPasswords.userId, users.id))
    .where(and(where, eq(users.status, "active")))
    .limit(1);
  return row;
}

const isLocked = (deps: Deps, row: Credential) =>
  Boolean(row.lockedUntil && row.lockedUntil > deps.clock.now());

/**
 * One more wrong password; the 5th in a row locks password sign-in for 15 minutes (the counter
 * starts again). `userId` null (unknown, disabled, no password, locked): the same two statements
 * run and match no row, so every failed sign-in costs one hash and one batch (no timing difference).
 * The audit row is an `INSERT … SELECT` inside that batch: an extra write only for real accounts
 * would tell a stranger the account exists. Single wrong passwords are not audited; the lock is.
 */
async function recordFailure(deps: Deps, userId: string | null) {
  const now = deps.clock.now();
  const lockedUntil = new Date(Date.parse(now) + LOCK_MS).toISOString();
  const locks = sql`${userPasswords.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS}`;
  const mine = eq(userPasswords.userId, userId ?? "");
  const count = deps.db
    .update(userPasswords)
    .set({
      failedAttempts: sql`CASE WHEN ${locks} THEN 0 ELSE ${userPasswords.failedAttempts} + 1 END`,
      lockedUntil: sql`CASE WHEN ${locks} THEN ${lockedUntil} ELSE ${userPasswords.lockedUntil} END`,
    })
    .where(mine);
  // Columns in table order (Drizzle's rule for INSERT … SELECT). No row unless this call locked.
  const lockAudit = deps.db.insert(auditLog).select(
    deps.db
      .select({
        id: sql<string>`${deps.ids.newId()}`.as("id"),
        actorType: sql<"system">`'system'`.as("actor_type"),
        actorId: sql<null>`NULL`.as("actor_id"),
        action: sql<string>`'auth.lockout'`.as("action"),
        targetType: sql<string>`'user'`.as("target_type"),
        targetId: userPasswords.userId,
        viaAi: sql<boolean>`0`.as("via_ai"),
        ipHash: sql<null>`NULL`.as("ip_hash"),
        meta: sql<Record<string, unknown>>`${JSON.stringify({ factor: "password" })}`.as("meta"),
        createdAt: sql<string>`${now}`.as("created_at"),
      })
      .from(userPasswords)
      .where(and(mine, eq(userPasswords.lockedUntil, lockedUntil))),
  );
  await deps.db.batch([count, lockAudit]);
}

/**
 * Checks a login name + password and returns the user id. The caller has already run Zod and the
 * captcha. Unknown name, disabled user, no password or a locked account: one hash anyway and the
 * same answer as a wrong password. A correct hash with an older setting is replaced.
 */
export async function loginWithPassword(
  deps: Deps,
  input: { login: string; password: string },
): Promise<string> {
  const secret = deps.config.authSecret;
  const row = await findCredential(deps, byLoginName(input.login));
  const usable = row?.hash && !isLocked(deps, row) ? row : undefined;
  const check = await verifyPassword(secret, input.password, usable?.hash);
  if (!usable || !check.ok) {
    await recordFailure(deps, usable?.userId ?? null);
    throw wrongLogin();
  }
  if (check.outdated || usable.failedAttempts) {
    const hash = check.outdated ? await hashPassword(secret, input.password) : undefined;
    await deps.db
      .update(userPasswords)
      .set({ failedAttempts: 0, lockedUntil: null, ...(hash && { hash, updatedAt: deps.clock.now() }) })
      .where(eq(userPasswords.userId, usable.userId));
  }
  return usable.userId;
}

/** The part Zod cannot see: the password must not be the account's username or email. */
export function assertNotLoginName(password: string, owner: Omit<PasswordOwner, "id">): void {
  const typed = password.trim().toLowerCase();
  if (typed === owner.username || (owner.email !== null && typed === owner.email)) {
    throw new AppError("validation", "Invalid password", {
      password: ["Do not use your username or email as password"],
    });
  }
}

/** The values a new password row gets: a fresh hash and no lockout. */
export async function passwordRow(deps: Deps, userId: string, password: string) {
  const hash = await hashPassword(deps.config.authSecret, password);
  return { userId, hash, failedAttempts: 0, lockedUntil: null, updatedAt: deps.clock.now() };
}

/** Sets (or replaces) the password; also clears a lockout. The caller proved who the user is. */
export async function setPassword(deps: Deps, owner: PasswordOwner, password: string, actor: Actor | null) {
  assertNotLoginName(password, owner);
  const { userId, ...row } = await passwordRow(deps, owner.id, password);
  await deps.db
    .insert(userPasswords)
    .values({ userId, ...row })
    .onConflictDoUpdate({ target: userPasswords.userId, set: row });
  await recordAudit(deps, actor, { action: "user.password_set", targetType: "user", targetId: owner.id });
}

/** The signed-in person's current password, checked like a sign-in (lockout counts, one hash). */
async function assertCurrentPassword(deps: Deps, row: Credential | undefined, password: string) {
  const usable = row?.hash && !isLocked(deps, row) ? row : undefined;
  const check = await verifyPassword(deps.config.authSecret, password, usable?.hash);
  if (!check.ok) {
    await recordFailure(deps, usable?.userId ?? null);
    throw new AppError("validation", "Wrong password", { currentPassword: ["Wrong password"] });
  }
}

/**
 * Before removing a sign-in method: the person's password, when they have one. People who sign in
 * only by a link have none; their fresh session is the proof.
 */
export async function confirmPassword(deps: Deps, userId: string, password?: string): Promise<void> {
  const row = await findCredential(deps, eq(users.id, userId));
  if (!row?.hash) return;
  await assertCurrentPassword(deps, row, password ?? "");
}

export type PasswordSession = { userId: string; username: string; email: string | null; sessionId: string };

/**
 * "My account → change password": the current password is checked like a sign-in (lockout counts,
 * at most two hashes). Every other session of the person ends and their AI apps are disconnected.
 */
export async function changePassword(
  deps: Deps,
  actor: Actor,
  session: PasswordSession,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  // Checked before the hash too, so a bad new password costs no hash and no lockout count.
  assertNotLoginName(input.newPassword, session);
  const row = await findCredential(deps, eq(users.id, session.userId));
  await assertCurrentPassword(deps, row, input.currentPassword);
  const owner = { id: session.userId, username: session.username, email: session.email };
  await setPassword(deps, owner, input.newPassword, actor);
  await revokeAllSessions(deps, session.userId, session.sessionId);
  await disconnectAiApps(deps, session.userId, actor);
}

/** A new password ends every AI app's access too: whoever knew the old one may have connected one. */
export async function disconnectAiApps(deps: Deps, userId: string, actor: Actor | null): Promise<void> {
  const apps = await revokeGrantRows(deps.db, userId, deps.clock.now());
  if (apps.length === 0) return;
  await recordAudit(deps, actor, {
    action: "oauth.revoke_all",
    targetType: "user",
    targetId: userId,
    meta: { apps: apps.length },
  });
}
