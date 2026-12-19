import { and, eq, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { batchGuardWith, runGuarded } from "../../db/db.js";
import { recoveryCodes, userPasswords, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { keyedHash, newOneTimeCode, normalizeOneTimeCode } from "./crypto.js";
import { assertNotLoginName, byLoginName, passwordRow } from "./password.service.js";
import { finishReset } from "./reset.js";
import { type CurrentSession, requireFreshSession } from "./sessions.service.js";

// Recovery codes: the way back in without email (ADR 0018). Shown once; only keyed hashes are stored.

export const RECOVERY_CODE_COUNT = 10;
const wrongCode = () => new AppError("unauthenticated", "Wrong username or recovery code");

const hashCode = (deps: Pick<Deps, "config">, code: string) =>
  keyedHash(deps.config.authSecret, "recovery-code", normalizeOneTimeCode(code));

/** A new set of codes and the row that stores their hashes (for a caller's batch). */
export async function newRecoveryCodes(deps: Deps, userId: string) {
  const codes = Array.from({ length: RECOVERY_CODE_COUNT }, newOneTimeCode);
  const codeHashes = await Promise.all(codes.map((code) => hashCode(deps, code)));
  return { codes, row: { userId, codeHashes, createdAt: deps.clock.now() } };
}

/**
 * "My account → new recovery codes": the old set stops working. Needs a recent sign-in, so a
 * stolen session cannot print itself a way back in. Returns the codes to show once.
 */
export async function regenerateRecoveryCodes(
  deps: Deps,
  actor: Actor,
  session: Pick<CurrentSession, "userId" | "createdAt">,
): Promise<string[]> {
  if (actor.type !== "user" || actor.userId !== session.userId) {
    throw new AppError("forbidden", "Only the person can make their recovery codes");
  }
  requireFreshSession(deps, session, "Sign out and sign in again to make new recovery codes");
  const { codes, row } = await newRecoveryCodes(deps, session.userId);
  const { userId, ...set } = row;
  await deps.db.insert(recoveryCodes).values(row).onConflictDoUpdate({ target: recoveryCodes.userId, set });
  await recordAudit(deps, actor, {
    action: "user.recovery_codes_made",
    targetType: "user",
    targetId: userId,
  });
  return codes;
}

/** How many unused codes the person has (for "My account"). */
export async function recoveryCodesLeft(deps: Deps, userId: string): Promise<number> {
  const [row] = await deps.db
    .select({ hashes: recoveryCodes.codeHashes })
    .from(recoveryCodes)
    .where(eq(recoveryCodes.userId, userId));
  return row?.hashes.length ?? 0;
}

async function findAccount(deps: Deps, login: string) {
  const [row] = await deps.db
    .select({ id: users.id, username: users.username, email: users.email, hashes: recoveryCodes.codeHashes })
    .from(users)
    .leftJoin(recoveryCodes, eq(recoveryCodes.userId, users.id))
    .where(and(byLoginName(login), eq(users.status, "active")))
    .limit(1);
  return row;
}

/**
 * "Lost password" with a recovery code: the code is used up and the new password set in one
 * batch, guarded on the code list read before, so one code works once even when two requests
 * race. Unknown name, no codes or a wrong code: one answer. Every reset ends all sessions and
 * is audited. The passkeys and authenticator app stay: a code list alone must not pass them.
 */
export async function resetWithRecoveryCode(
  deps: Deps,
  input: { login: string; code: string; password: string },
): Promise<{ userId: string; codesLeft: number }> {
  const typed = input.login.includes("@")
    ? { username: "", email: input.login }
    : { username: input.login, email: null };
  assertNotLoginName(input.password, typed);
  const [account, hash] = await Promise.all([findAccount(deps, input.login), hashCode(deps, input.code)]);
  if (!account?.hashes?.includes(hash)) throw wrongCode();
  assertNotLoginName(input.password, account);
  const left = account.hashes.filter((h) => h !== hash);
  const { userId, ...password } = await passwordRow(deps, account.id, input.password);
  const done = await runGuarded(deps.db, [
    batchGuardWith(
      deps.db,
      sql`EXISTS (SELECT 1 FROM ${recoveryCodes} WHERE ${recoveryCodes.userId} = ${userId} AND ${recoveryCodes.codeHashes} = ${JSON.stringify(account.hashes)})`,
    ),
    deps.db.update(recoveryCodes).set({ codeHashes: left }).where(eq(recoveryCodes.userId, userId)),
    deps.db
      .insert(userPasswords)
      .values({ userId, ...password })
      .onConflictDoUpdate({ target: userPasswords.userId, set: password }),
  ]);
  if (!done) throw wrongCode();
  await finishReset(deps, userId, "recovery_code");
  return { userId, codesLeft: left.length };
}
