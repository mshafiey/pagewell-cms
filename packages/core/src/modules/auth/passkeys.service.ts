import {
  type AuthenticationResponseJSON,
  type AuthenticatorTransport,
  generateAuthenticationOptions,
  generateRegistrationOptions,
  type RegistrationResponseJSON,
  verifyAuthenticationResponse,
  verifyRegistrationResponse,
} from "@simplewebauthn/server";
import { and, eq, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { passkeys } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { consumeChallenge, saveChallenge } from "./challenges.js";
import { type CurrentSession, requireOwnFreshSession } from "./sessions.service.js";
import { type AuthUser, requireActiveUser } from "./users.js";

/** Relying party: the admin origin and its host name as RP id. */
export type RelyingParty = { name: string; id: string; origin: string };

/** The relying party from the configured admin origin (never from a request header). */
export function relyingParty(deps: Pick<Deps, "config">): RelyingParty {
  const origin = new URL(deps.config.adminOrigin);
  return { name: "Pagewell", id: origin.hostname, origin: origin.origin };
}
// A copy in a fresh buffer, whatever the driver returned.
const blobBytes = (value: Uint8Array | ArrayBuffer | number[]) => new Uint8Array(value as ArrayLike<number>);
const failed = () => new AppError("unauthenticated", "Passkey check failed");

async function userPasskeys(deps: Deps, userId: string) {
  return deps.db
    .select({ id: passkeys.id, transports: passkeys.transports })
    .from(passkeys)
    .where(eq(passkeys.userId, userId));
}
const descriptors = (rows: { id: string; transports: string[] | null }[]) =>
  rows.map((r) => ({ id: r.id, transports: (r.transports ?? undefined) as AuthenticatorTransport[] }));

// simplewebauthn throws on any mismatch (origin, RP id, challenge, signature): all of it is a failed login.
async function verified<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch {
    throw failed();
  }
}

/** Who adds a passkey: the person themself, in a recent sign-in. */
export type PasskeySession = Pick<CurrentSession, "userId" | "createdAt">;
const NOT_FRESH = "Sign out and sign in again to add a passkey";

async function registeringUser(deps: Deps, actor: Actor, session: PasskeySession): Promise<AuthUser> {
  requireOwnFreshSession(deps, actor, session, NOT_FRESH);
  return requireActiveUser(deps, session.userId);
}

export async function passkeyRegisterOptions(
  deps: Deps,
  rp: RelyingParty,
  actor: Actor,
  session: PasskeySession,
) {
  const user = await registeringUser(deps, actor, session);
  const options = await generateRegistrationOptions({
    rpName: rp.name,
    rpID: rp.id,
    userName: user.username,
    userDisplayName: user.displayName,
    userID: new Uint8Array(new TextEncoder().encode(user.id)),
    attestationType: "none",
    excludeCredentials: descriptors(await userPasskeys(deps, user.id)),
    authenticatorSelection: { residentKey: "preferred", userVerification: "required" },
  });
  const challengeId = await saveChallenge(deps, "register", user.id, options.challenge);
  return { challengeId, options };
}

export type RegisterInput = { challengeId: string; name: string; response: RegistrationResponseJSON };

export async function passkeyRegisterVerify(
  deps: Deps,
  rp: RelyingParty,
  actor: Actor,
  session: PasskeySession,
  input: RegisterInput,
) {
  const user = await registeringUser(deps, actor, session);
  const expectedChallenge = await consumeChallenge(deps, "register", user.id, input.challengeId);
  const result = await verified(() =>
    verifyRegistrationResponse({
      response: input.response,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
    }),
  );
  if (!result.verified) throw failed();
  const { credential } = result.registrationInfo;
  const inserted = await deps.db
    .insert(passkeys)
    .values({
      id: credential.id,
      userId: user.id,
      // Raw bytes through `sql`: Drizzle's buffer mode needs Node's `Buffer`, which some runtimes lack.
      publicKey: sql`${credential.publicKey}`,
      counter: credential.counter,
      transports: credential.transports ?? null,
      name: input.name,
      createdAt: deps.clock.now(),
    })
    .onConflictDoNothing()
    .returning({ id: passkeys.id });
  if (inserted.length === 0) throw new AppError("conflict", "This passkey is already registered");
  await recordAudit(deps, null, { action: "user.passkey_added", targetType: "user", targetId: user.id });
  return { id: credential.id };
}

export async function passkeyLoginOptions(deps: Deps, rp: RelyingParty, user: AuthUser) {
  const allow = await userPasskeys(deps, user.id);
  if (allow.length === 0) throw new AppError("not_found", "No passkey registered");
  const options = await generateAuthenticationOptions({
    rpID: rp.id,
    allowCredentials: descriptors(allow),
    userVerification: "required",
  });
  const challengeId = await saveChallenge(deps, "login", user.id, options.challenge);
  return { challengeId, options };
}

export type LoginInput = { challengeId: string; response: AuthenticationResponseJSON };

/** Verifies a passkey login for this user only, then saves the new signature counter. */
export async function passkeyLoginVerify(deps: Deps, rp: RelyingParty, user: AuthUser, input: LoginInput) {
  const expectedChallenge = await consumeChallenge(deps, "login", user.id, input.challengeId);
  const [key] = await deps.db
    .select({
      id: passkeys.id,
      counter: passkeys.counter,
      transports: passkeys.transports,
      // Drivers return a blob as Uint8Array, ArrayBuffer or number[]; read it raw (see insert).
      publicKey: sql<Uint8Array | ArrayBuffer | number[]>`${passkeys.publicKey}`,
    })
    .from(passkeys)
    .where(and(eq(passkeys.id, input.response.id), eq(passkeys.userId, user.id)))
    .limit(1);
  if (!key) throw failed();
  const result = await verified(() =>
    verifyAuthenticationResponse({
      response: input.response,
      expectedChallenge,
      expectedOrigin: rp.origin,
      expectedRPID: rp.id,
      requireUserVerification: true,
      credential: {
        id: key.id,
        publicKey: blobBytes(key.publicKey),
        counter: key.counter,
        transports: (key.transports ?? undefined) as AuthenticatorTransport[],
      },
    }),
  );
  if (!result.verified) throw failed();
  // Guarded on the counter we checked: of two parallel logins with the same counter only one wins.
  const { newCounter } = result.authenticationInfo;
  const updated = await deps.db
    .update(passkeys)
    .set({ counter: newCounter, lastUsedAt: deps.clock.now() })
    .where(and(eq(passkeys.id, key.id), eq(passkeys.counter, key.counter)))
    .returning({ id: passkeys.id });
  if (updated.length === 0) throw failed();
}
