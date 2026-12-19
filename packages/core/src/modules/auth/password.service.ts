import { and, eq, type SQL } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { userPasswords, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { revokeGrantRows } from "../oauth/oauth.repo.js";
import { deleteUserLinks } from "./links.js";
import { hashPassword, verifyPassword } from "./password.js";
import {
  assertNetworkMayTry,
  clearPasswordTries,
  networkKey,
  recordPasswordFailure,
  reservePasswordTry,
} from "./password-limits.js";
import { type CurrentSession, requireOwnFreshSession, revokeAllSessions } from "./sessions.service.js";

// Password sign-in and password changes.

const wrongLogin = () => new AppError("unauthenticated", "Wrong username or password");

type Credential = { userId: string; hash: string | null };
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
    })
    .from(users)
    .leftJoin(userPasswords, eq(userPasswords.userId, users.id))
    .where(and(where, eq(users.status, "active")))
    .limit(1);
  return row;
}

/**
 * Checks a login name + password and returns the user id. The caller has already run Zod and the
 * captcha. Limits: see `password-limits.ts`. Unknown name, disabled user, no password or an account
 * that must wait: the same statements, one hash anyway and the same answer as a wrong password.
 * A correct hash with an older setting is replaced.
 */
export async function loginWithPassword(
  deps: Deps,
  input: { login: string; password: string; ip?: string },
): Promise<string> {
  const secret = deps.config.authSecret;
  const ipHash = await networkKey(deps, input.ip);
  await assertNetworkMayTry(deps, ipHash);
  const row = await findCredential(deps, byLoginName(input.login));
  const usable = (await reservePasswordTry(deps, row?.hash ? row.userId : null)) ? row : undefined;
  const check = await verifyPassword(secret, input.password, usable?.hash);
  if (!usable || !check.ok) {
    await recordPasswordFailure(deps, usable?.userId ?? null, ipHash);
    throw wrongLogin();
  }
  const hash = check.outdated ? await hashPassword(secret, input.password) : undefined;
  await clearPasswordTries(deps, usable.userId, hash);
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

/**
 * The first password of a user who has none (an invite). False when one exists already: an invite
 * must never replace a password, since that would skip what a reset does.
 */
export async function setFirstPassword(deps: Deps, owner: PasswordOwner, password: string): Promise<boolean> {
  assertNotLoginName(password, owner);
  const added = await deps.db
    .insert(userPasswords)
    .values(await passwordRow(deps, owner.id, password))
    .onConflictDoNothing()
    .returning({ userId: userPasswords.userId });
  if (added.length === 0) return false;
  await recordAudit(deps, null, { action: "user.password_set", targetType: "user", targetId: owner.id });
  return true;
}

/**
 * The signed-in person's current password, counted like a sign-in try (one hash). Waiting is said
 * plainly here: the person is signed in, so it tells nobody that the account exists.
 */
async function assertCurrentPassword(deps: Deps, row: Credential | undefined, password: string) {
  if (row?.hash && !(await reservePasswordTry(deps, row.userId))) {
    throw new AppError("rate_limited", "Too many wrong passwords. Wait a minute and try again");
  }
  const check = await verifyPassword(deps.config.authSecret, password, row?.hash);
  if (!row?.hash || !check.ok) {
    await recordPasswordFailure(deps, row?.hash ? row.userId : null, null);
    throw new AppError("validation", "Wrong password", { currentPassword: ["Wrong password"] });
  }
  await clearPasswordTries(deps, row.userId);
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

export type PasswordSession = Pick<
  CurrentSession,
  "userId" | "username" | "email" | "sessionId" | "createdAt"
>;

/**
 * "My account → change password": the current password is checked like a sign-in (it counts as a try,
 * at most two hashes). Needs a recent sign-in. Every other session of the person ends, their
 * one-time links stop working and their AI apps are disconnected.
 */
export async function changePassword(
  deps: Deps,
  actor: Actor,
  session: PasswordSession,
  input: { currentPassword: string; newPassword: string },
): Promise<void> {
  requireOwnFreshSession(deps, actor, session, "Sign out and sign in again to change your password");
  // Checked before the hash too, so a bad new password costs no hash and no try.
  assertNotLoginName(input.newPassword, session);
  const row = await findCredential(deps, eq(users.id, session.userId));
  await assertCurrentPassword(deps, row, input.currentPassword);
  const owner = { id: session.userId, username: session.username, email: session.email };
  await setPassword(deps, owner, input.newPassword, actor);
  await revokeAllSessions(deps, session.userId, session.sessionId);
  await deleteUserLinks(deps, session.userId);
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
