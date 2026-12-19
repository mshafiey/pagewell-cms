import type { ResetMethod } from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { recordAudit } from "../audit/audit.service.js";
import { deleteTwoFactorRows } from "../users/users.repo.js";
import { deleteUserLinks } from "./links.js";
import { RESET_ACTION } from "./notice.js";
import { disconnectAiApps } from "./password.service.js";
import { revokeAllSessions } from "./sessions.service.js";

// What every password reset does after the new password is stored (ADR 0018).

/**
 * Ends every session, one-time link and AI app of the person (whoever had the old password is out) and writes
 * the reset to the audit log, which also drives the notice at the next sign-in. The hosting reset
 * proves ownership, so it removes the passkeys and the authenticator app too.
 */
export async function finishReset(deps: Deps, userId: string, method: ResetMethod): Promise<void> {
  const removed = method === "hosting" ? await deleteTwoFactorRows(deps.db, userId) : undefined;
  await revokeAllSessions(deps, userId);
  await deleteUserLinks(deps, userId);
  await disconnectAiApps(deps, userId, null);
  await recordAudit(deps, null, {
    action: RESET_ACTION,
    targetType: "user",
    targetId: userId,
    meta: { method, ...(removed && { removedTwoFactor: removed.passkeys > 0 || removed.totp }) },
  });
}
