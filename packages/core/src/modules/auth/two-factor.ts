import type { LoginResult, SecondFactor } from "@pagewell/schemas";
import { and, eq, gt, isNotNull, sql } from "drizzle-orm";
import { passkeys, sessions, totpSecrets, userPasswords, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { readBlob, signBlob } from "./signed-blob.js";
import type { AuthUser } from "./users.js";

// Optional second factor: a person with a passkey or a confirmed authenticator app proves it after
// the password or link. In between they hold a short signed ticket, never a session.

const TICKET_PURPOSE = "login-2fa-ticket";
const TICKET_MS = 5 * 60 * 1000;
type Ticket = { u: string; exp: string };

/** The second factors this user has turned on (one query). */
export async function secondFactors(deps: Deps, userId: string): Promise<SecondFactor[]> {
  const [row] = await deps.db
    .select({
      totp: sql<number>`EXISTS (SELECT 1 FROM ${totpSecrets} WHERE ${and(
        eq(totpSecrets.userId, userId),
        isNotNull(totpSecrets.confirmedAt),
      )})`,
      passkey: sql<number>`EXISTS (SELECT 1 FROM ${passkeys} WHERE ${eq(passkeys.userId, userId)})`,
    })
    .from(users)
    .where(eq(users.id, userId));
  const methods: SecondFactor[] = [];
  if (row?.passkey) methods.push("passkey");
  if (row?.totp) methods.push("totp");
  return methods;
}

/** After a passed password or link: sign in now, or hand out a ticket for the second factor. */
export async function afterFirstFactor(deps: Deps, userId: string): Promise<LoginResult> {
  const methods = await secondFactors(deps, userId);
  if (methods.length === 0) return { status: "signed_in", userId };
  const exp = new Date(Date.parse(deps.clock.now()) + TICKET_MS).toISOString();
  return {
    status: "two_factor",
    ticket: await signBlob(deps.config.authSecret, TICKET_PURPOSE, { u: userId, exp }),
    methods,
  };
}

/** True when the person's password was set, or one of their sessions revoked, after `since`. */
const changedSince = (userId: string, since: string) =>
  sql<number>`EXISTS (SELECT 1 FROM ${userPasswords} WHERE ${and(
    eq(userPasswords.userId, userId),
    gt(userPasswords.updatedAt, since),
  )}) OR EXISTS (SELECT 1 FROM ${sessions} WHERE ${and(
    eq(sessions.userId, userId),
    gt(sessions.revokedAt, since),
  )})`;

/**
 * The active user behind a valid, unexpired ticket. The ticket alone never signs anyone in.
 * A ticket ends early when, after it was issued, the password was set or a session of the person was
 * revoked (reset, change, sign out, "sign out everywhere"): the first factor it stands for is stale.
 */
export async function userFromTicket(deps: Deps, ticket: string): Promise<AuthUser> {
  const expired = () => new AppError("unauthenticated", "Sign in again: this step expired");
  const claims = await readBlob<Ticket>(deps.config.authSecret, TICKET_PURPOSE, ticket);
  if (!claims || claims.exp <= deps.clock.now()) throw expired();
  const issuedAt = new Date(Date.parse(claims.exp) - TICKET_MS).toISOString();
  const [user] = await deps.db
    .select({
      id: users.id,
      username: users.username,
      displayName: users.displayName,
      stale: changedSince(claims.u, issuedAt),
    })
    .from(users)
    .where(and(eq(users.id, claims.u), eq(users.status, "active")))
    .limit(1);
  if (!user || user.stale) throw expired();
  return { id: user.id, username: user.username, displayName: user.displayName };
}
