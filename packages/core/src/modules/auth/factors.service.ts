import { and, eq, isNotNull } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { passkeys, totpSecrets } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { confirmPassword } from "./password.service.js";
import { type CurrentSession, requireFreshSession, revokeAllSessions } from "./sessions.service.js";

// "My account → remove a sign-in method": a lost phone or security key. The owner's reset for
// another person lives in `users.service.ts` (`resetTwoFactor`).

export type FactorSession = CurrentSession & { actor: Actor };

const NOT_FRESH = "Sign out and sign in again to remove a sign-in method";

/** Fresh session (the second factor was just proven, if any) + the password when the person has one. */
async function assertMayRemove(deps: Deps, session: FactorSession, password?: string) {
  requireFreshSession(deps, session, NOT_FRESH);
  await confirmPassword(deps, session.userId, password);
}

/** Removes one of the caller's own passkeys. Someone else's passkey id answers "not found". */
export async function removeOwnPasskey(
  deps: Deps,
  session: FactorSession,
  input: { id: string; password?: string },
) {
  await assertMayRemove(deps, session, input.password);
  const [removed] = await deps.db
    .delete(passkeys)
    .where(and(eq(passkeys.id, input.id), eq(passkeys.userId, session.userId)))
    .returning({ id: passkeys.id });
  if (!removed) throw new AppError("not_found", "Passkey not found");
  await recordAudit(deps, session.actor, {
    action: "user.passkey_removed",
    targetType: "user",
    targetId: session.userId,
  });
  // The lost device may still be signed in: end every other session (as a password change does).
  await revokeAllSessions(deps, session.userId, session.sessionId);
}

/** Turns the caller's authenticator app off: the secret and the unused backup codes are deleted. */
export async function disableOwnTotp(deps: Deps, session: FactorSession, password?: string) {
  await assertMayRemove(deps, session, password);
  const [removed] = await deps.db
    .delete(totpSecrets)
    .where(and(eq(totpSecrets.userId, session.userId), isNotNull(totpSecrets.confirmedAt)))
    .returning({ userId: totpSecrets.userId });
  if (!removed) throw new AppError("not_found", "The authenticator app is not turned on");
  await recordAudit(deps, session.actor, {
    action: "user.totp_disabled",
    targetType: "user",
    targetId: session.userId,
  });
  await revokeAllSessions(deps, session.userId, session.sessionId);
}
