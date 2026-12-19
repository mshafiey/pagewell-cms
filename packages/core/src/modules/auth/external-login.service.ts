import type { ExternalLoginRequest } from "@pagewell/schemas";
import { and, eq, isNull, lt, or, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { externalIdentities, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { hmac, safeEqual, utf8 } from "./crypto.js";
import { type IssuedLink, issueLink } from "./links.js";

// A general extension point (ADR 0019): a plugin may ask the site for a one-time sign-in link for
// a user's linked identity on another service. Core knows no such service. The request is signed
// with a secret the plugin and the site share; the link works once, for 10 minutes.

/** How old a signed request may be, and how far ahead of our clock (a time far ahead would block later requests). */
const MAX_AGE_MS = 5 * 60 * 1000;
const MAX_SKEW_MS = 5 * 1000;
const MIN_SECRET_LENGTH = 32;
const refused = () => new AppError("unauthenticated", "This sign-in request is not valid");

type Claims = Omit<ExternalLoginRequest, "signature">;

function assertSecret(secret: string) {
  if (secret.length < MIN_SECRET_LENGTH)
    throw new Error(`external login secret needs ${MIN_SECRET_LENGTH}+ characters`);
}

/**
 * The signature of a request: HMAC-SHA256 (hex) with the shared secret over a versioned message.
 * The message names the site's admin origin, so a request signed for one site never works on
 * another site that shares the secret.
 */
export async function signExternalLoginRequest(
  secret: string,
  adminOrigin: string,
  claims: Claims,
): Promise<string> {
  assertSecret(secret);
  const origin = new URL(adminOrigin).origin;
  const message = ["pagewell-external-login-v2", origin, claims.provider, claims.subject, claims.issuedAt];
  const mac = new Uint8Array(await hmac(utf8(secret), utf8(message.join("\n"))));
  return [...mac].map((b) => b.toString(16).padStart(2, "0")).join("");
}

/** Links an identity to the signed-in person (a plugin calls this, for example during setup). People only. */
export async function linkExternalIdentity(
  deps: Deps,
  actor: Actor,
  identity: { provider: string; subject: string },
): Promise<void> {
  if (actor.type !== "user") throw new AppError("forbidden", "Only a person can link an account");
  const row = { ...identity, userId: actor.userId, createdAt: deps.clock.now(), lastRequestAt: null };
  const inserted = await deps.db
    .insert(externalIdentities)
    .values(row)
    .onConflictDoNothing()
    .returning({ userId: externalIdentities.userId });
  if (inserted.length === 0) throw new AppError("conflict", "This account is already linked");
  await recordAudit(deps, actor, {
    action: "user.external_linked",
    targetType: "user",
    targetId: actor.userId,
    meta: { provider: identity.provider },
  });
}

/** Removes the person's own link to a provider. False when there was none. */
export async function unlinkExternalIdentity(deps: Deps, actor: Actor, provider: string): Promise<boolean> {
  if (actor.type !== "user") throw new AppError("forbidden", "Only a person can unlink an account");
  const removed = await deps.db
    .delete(externalIdentities)
    .where(and(eq(externalIdentities.userId, actor.userId), eq(externalIdentities.provider, provider)))
    .returning({ userId: externalIdentities.userId });
  if (removed.length === 0) return false;
  await recordAudit(deps, actor, {
    action: "user.external_unlinked",
    targetType: "user",
    targetId: actor.userId,
    meta: { provider },
  });
  return true;
}

function assertFresh(deps: Deps, issuedAt: string) {
  const age = Date.parse(deps.clock.now()) - Date.parse(issuedAt);
  if (!(age <= MAX_AGE_MS && age >= -MAX_SKEW_MS)) throw refused();
}

/**
 * Checks a signed request and issues the sign-in link for the linked, active user. A request is
 * taken only if it is newer than the last one taken for this identity (a guarded update), so a
 * copied request cannot get a second link. Every refusal gives one answer; the cause is logged.
 */
export async function issueExternalLoginLink(
  deps: Deps,
  secret: string,
  request: ExternalLoginRequest,
): Promise<IssuedLink> {
  const { signature, ...claims } = request;
  if (!safeEqual(signature, await signExternalLoginRequest(secret, deps.config.adminOrigin, claims))) {
    deps.log.warn("auth.external_refused", { reason: "signature", provider: claims.provider });
    throw refused();
  }
  assertFresh(deps, claims.issuedAt);
  // One precision, so the text comparison below orders times correctly.
  const issuedAt = new Date(claims.issuedAt).toISOString();
  const e = externalIdentities;
  const userActive = sql`EXISTS (SELECT 1 FROM ${users} WHERE ${users.id} = ${e.userId} AND ${users.status} = 'active')`;
  const [taken] = await deps.db
    .update(e)
    .set({ lastRequestAt: issuedAt })
    .where(
      and(
        eq(e.provider, claims.provider),
        eq(e.subject, claims.subject),
        or(isNull(e.lastRequestAt), lt(e.lastRequestAt, issuedAt)),
        userActive,
      ),
    )
    .returning({ userId: e.userId });
  if (!taken) {
    deps.log.warn("auth.external_refused", { reason: "identity_or_replay", provider: claims.provider });
    throw refused();
  }
  const link = await issueLink(deps, taken.userId, "external");
  await recordAudit(deps, null, {
    action: "auth.external_link",
    targetType: "user",
    targetId: taken.userId,
    meta: { provider: claims.provider },
  });
  return link;
}
