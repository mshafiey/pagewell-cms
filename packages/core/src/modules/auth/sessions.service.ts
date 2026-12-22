import { type Role, RoleSchema, type SecurityNotice } from "@pagewell/schemas";
import { and, eq, isNull, ne } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { sessions, userRoles, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { hashIp, randomToken, sha256Hex } from "./crypto.js";
import { pendingNotice } from "./notice.js";

// 12 h idle, 7 days at most; only the SHA-256 of the token is stored.
export const SESSION_IDLE_MS = 12 * 60 * 60 * 1000;
export const SESSION_MAX_MS = 7 * 24 * 60 * 60 * 1000;
/** Adding a sign-in method or an AI app needs a sign-in this recent. */
export const FRESH_SESSION_MS = 15 * 60 * 1000;
// Skip the "last seen" write when it is fresh, so most requests cost one read.
const TOUCH_AFTER_MS = 60 * 1000;

/** The factor proven last (after a second-factor ticket: the second one). */
export type LoginMethod = "password" | "link" | "setup" | "external" | "totp" | "passkey";
export type SessionMeta = { method: LoginMethod; ip?: string; userAgent?: string };
export type CurrentSession = {
  sessionId: string;
  userId: string;
  username: string;
  email: string | null;
  role: Role;
  createdAt: string;
};

export const plusMs = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();
const unauthenticated = () => new AppError("unauthenticated", "Sign in required");

/**
 * A new session for a user who just proved a login factor. `replacesToken` (the old cookie, if
 * any) is revoked in the same batch: the session id always rotates on login. Every sign-in is in
 * the audit log (`auth.login`). `notice`: a password reset since the last sign-in, to show once.
 */
export async function createSession(
  deps: Deps,
  userId: string,
  meta: SessionMeta,
  replacesToken?: string,
): Promise<{ token: string; expiresAt: string; notice: SecurityNotice | null }> {
  const notice = await pendingNotice(deps, userId);
  const now = deps.clock.now();
  const token = randomToken();
  const expiresAt = plusMs(now, SESSION_MAX_MS);
  const ipHash = meta.ip ? await hashIp(deps.config.authSecret, meta.ip) : undefined;
  const insert = deps.db.insert(sessions).values({
    id: deps.ids.newId(),
    userId,
    tokenHash: await sha256Hex(token),
    createdAt: now,
    lastSeenAt: now,
    expiresAt,
    ipHash: ipHash ?? null,
    userAgent: meta.userAgent?.slice(0, 256) ?? null,
  });
  const login = deps.db.update(users).set({ lastLoginAt: now }).where(eq(users.id, userId));
  if (!replacesToken) {
    await deps.db.batch([insert, login]);
  } else {
    const old = await sha256Hex(replacesToken);
    const revoke = deps.db
      .update(sessions)
      .set({ revokedAt: now })
      .where(and(eq(sessions.tokenHash, old), isNull(sessions.revokedAt)));
    await deps.db.batch([revoke, insert, login]);
  }
  // After the batch: if this write fails the request fails and the new token is never sent.
  await recordAudit(deps, null, {
    action: "auth.login",
    targetType: "user",
    targetId: userId,
    meta: { method: meta.method },
    ...(ipHash && { ipHash }),
  });
  return { token, expiresAt, notice };
}

/** The session behind a cookie token, or `unauthenticated` (unknown, revoked, idle, expired, user disabled). */
export async function getSession(deps: Deps, token: string): Promise<CurrentSession> {
  const now = deps.clock.now();
  const [row] = await deps.db
    .select({
      sessionId: sessions.id,
      userId: sessions.userId,
      username: users.username,
      email: users.email,
      status: users.status,
      role: userRoles.roleId,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      expiresAt: sessions.expiresAt,
      revokedAt: sessions.revokedAt,
    })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .innerJoin(userRoles, eq(userRoles.userId, sessions.userId))
    .where(eq(sessions.tokenHash, await sha256Hex(token)))
    .limit(1);
  // A user without a known role has no permissions at all, so they cannot sign in either.
  const role = RoleSchema.safeParse(row?.role);
  if (!row || row.revokedAt || row.status !== "active" || !role.success) throw unauthenticated();
  if (row.expiresAt <= now || plusMs(row.lastSeenAt, SESSION_IDLE_MS) <= now) throw unauthenticated();
  if (plusMs(row.lastSeenAt, TOUCH_AFTER_MS) <= now) {
    await deps.db.update(sessions).set({ lastSeenAt: now }).where(eq(sessions.id, row.sessionId));
  }
  const { sessionId, userId, username, email, createdAt } = row;
  return { sessionId, userId, username, email, role: role.data, createdAt };
}

/** What the "signed in just now" check needs of a session. */
export type FreshSession = Pick<CurrentSession, "userId" | "createdAt">;

/** Signed in at most 15 minutes ago (the id rotates on every login, so `createdAt` is the last one). */
export function isFreshSession(
  deps: Pick<Deps, "clock">,
  session: Pick<CurrentSession, "createdAt">,
): boolean {
  return plusMs(session.createdAt, FRESH_SESSION_MS) > deps.clock.now();
}

/**
 * Adding a sign-in method, new recovery codes or an AI app need a recent sign-in. Otherwise a
 * stolen cookie or an unlocked laptop could add its own way in and keep access (ASVS 3.7.1).
 */
export function requireFreshSession(
  deps: Pick<Deps, "clock">,
  session: Pick<CurrentSession, "createdAt">,
  message = "Sign out and sign in again to do this",
): void {
  if (!isFreshSession(deps, session)) throw new AppError("forbidden", message);
}

/**
 * The person themself, in a recent sign-in: never an AI client, never for someone else's session.
 * For adding a sign-in method or an AI app, for a new password, and for giving other people access
 * (ADR 0083).
 */
export function requireOwnFreshSession(
  deps: Pick<Deps, "clock">,
  actor: Actor,
  session: FreshSession,
  message?: string,
): void {
  if (actor.type !== "user" || actor.userId !== session.userId) {
    throw new AppError("forbidden", "Only the signed-in person can do this for their own account");
  }
  requireFreshSession(deps, session, message);
}

/** Sign-out of one session; in the audit log when it ended one. */
export async function revokeSession(deps: Deps, sessionId: string): Promise<void> {
  const [ended] = await deps.db
    .update(sessions)
    .set({ revokedAt: deps.clock.now() })
    .where(and(eq(sessions.id, sessionId), isNull(sessions.revokedAt)))
    .returning({ userId: sessions.userId });
  if (ended) {
    await recordAudit(deps, null, { action: "auth.logout", targetType: "user", targetId: ended.userId });
  }
}

/**
 * "Sign out everywhere" (`exceptSessionId`: keep this one, e.g. after a password change).
 * In the audit log when it ended at least one session.
 */
export async function revokeAllSessions(
  deps: Deps,
  userId: string,
  exceptSessionId?: string,
): Promise<number> {
  const keep = exceptSessionId ? ne(sessions.id, exceptSessionId) : undefined;
  const result = await deps.db
    .update(sessions)
    .set({ revokedAt: deps.clock.now() })
    .where(and(eq(sessions.userId, userId), isNull(sessions.revokedAt), keep))
    .returning({ id: sessions.id });
  if (result.length > 0) {
    await recordAudit(deps, null, {
      action: "auth.sessions_revoked",
      targetType: "user",
      targetId: userId,
      meta: { sessions: result.length },
    });
  }
  return result.length;
}
