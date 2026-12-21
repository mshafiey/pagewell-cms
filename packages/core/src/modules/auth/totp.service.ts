import { and, eq, isNotNull, isNull, lt, lte, or, sql } from "drizzle-orm";
import type { Actor } from "../../actor.js";
import { totpSecrets } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  keyedHash,
  newOneTimeCode,
  normalizeOneTimeCode,
  randomBytes,
} from "./crypto.js";
import { type CurrentSession, requireOwnFreshSession } from "./sessions.service.js";
import { otpauthUrl, verifyTotp } from "./totp.js";

const BACKUP_CODES = 10;
const ISSUER = "Pagewell";
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_MS = 15 * 60 * 1000;
const invalidCode = () => new AppError("unauthenticated", "Invalid code");

const hashBackupCode = (secret: string, code: string) =>
  keyedHash(secret, "backup-code", normalizeOneTimeCode(code));

async function findSecret(deps: Deps, userId: string) {
  const [row] = await deps.db.select().from(totpSecrets).where(eq(totpSecrets.userId, userId)).limit(1);
  return row;
}

const NOT_FRESH = "Sign out and sign in again to set up the authenticator app";

/**
 * Starts (or restarts) TOTP enrolment. The secret and backup codes are shown once; only the encrypted
 * secret and HMACs of the codes are stored. A confirmed TOTP cannot be replaced here. The person
 * themself, in a recent sign-in.
 */
export async function enrollTotp(
  deps: Deps,
  actor: Actor,
  session: Pick<CurrentSession, "userId" | "username" | "createdAt">,
) {
  requireOwnFreshSession(deps, actor, session, NOT_FRESH);
  const user = { id: session.userId, username: session.username };
  const existing = await findSecret(deps, user.id);
  if (existing?.confirmedAt) throw new AppError("conflict", "TOTP is already set up");
  const raw = randomBytes(20);
  const backupCodes = Array.from({ length: BACKUP_CODES }, newOneTimeCode);
  const row = {
    secretEnc: await encryptSecret(deps.config.authSecret, "totp", raw),
    backupCodeHashes: await Promise.all(backupCodes.map((c) => hashBackupCode(deps.config.authSecret, c))),
    lastUsedStep: null,
    confirmedAt: null,
    createdAt: deps.clock.now(),
  };
  await deps.db
    .insert(totpSecrets)
    .values({ userId: user.id, ...row })
    .onConflictDoUpdate({ target: totpSecrets.userId, set: row });
  const b32 = base32Encode(raw);
  return { secret: b32, otpauthUrl: otpauthUrl(ISSUER, user.username, b32), backupCodes };
}

/**
 * Accepts a TOTP code once: the step is saved with a guarded update, so the same code (or an
 * older one) fails even when two requests race.
 */
async function useTotpCode(deps: Deps, row: typeof totpSecrets.$inferSelect, code: string) {
  const key = await decryptSecret(deps.config.authSecret, "totp", row.secretEnc);
  const step = await verifyTotp(key, code, Date.parse(deps.clock.now()), row.lastUsedStep);
  if (step === null) throw invalidCode();
  const updated = await deps.db
    .update(totpSecrets)
    .set({ lastUsedStep: step, confirmedAt: row.confirmedAt ?? deps.clock.now() })
    .where(
      and(
        eq(totpSecrets.userId, row.userId),
        or(isNull(totpSecrets.lastUsedStep), lt(totpSecrets.lastUsedStep, step)),
      ),
    )
    .returning({ userId: totpSecrets.userId });
  if (updated.length === 0) throw invalidCode();
}

/** Finishes enrolment with the first valid code from the app (the person, in a recent sign-in). */
export async function confirmTotp(
  deps: Deps,
  actor: Actor,
  session: Pick<CurrentSession, "userId" | "createdAt">,
  code: string,
) {
  requireOwnFreshSession(deps, actor, session, NOT_FRESH);
  const userId = session.userId;
  const row = await findSecret(deps, userId);
  if (!row) throw new AppError("not_found", "Start TOTP setup first");
  if (row.confirmedAt) throw new AppError("conflict", "TOTP is already set up");
  await useTotpCode(deps, row, code);
  await recordAudit(deps, null, { action: "user.totp_enabled", targetType: "user", targetId: userId });
}

async function useBackupCode(deps: Deps, row: typeof totpSecrets.$inferSelect, code: string) {
  const hash = await hashBackupCode(deps.config.authSecret, code);
  if (!row.backupCodeHashes.includes(hash)) throw invalidCode();
  // Guarded on the old list: a parallel request with the same code changes nothing.
  const updated = await deps.db
    .update(totpSecrets)
    .set({ backupCodeHashes: row.backupCodeHashes.filter((h) => h !== hash) })
    .where(
      and(
        eq(totpSecrets.userId, row.userId),
        isNotNull(totpSecrets.confirmedAt),
        eq(totpSecrets.backupCodeHashes, row.backupCodeHashes),
      ),
    )
    .returning({ userId: totpSecrets.userId });
  if (updated.length === 0) throw invalidCode();
}

/**
 * Counts one try before the code is checked (a guarded update, so parallel guesses cannot pass
 * before the count lands). The 5th try in a row locks login codes for 15 minutes and the count
 * starts again. Null while locked. `locked`: this try set the lock.
 */
async function reserveTry(deps: Deps, userId: string): Promise<{ locked: boolean } | null> {
  const now = deps.clock.now();
  const lockedUntil = new Date(Date.parse(now) + LOCK_MS).toISOString();
  const locks = sql`${totpSecrets.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS}`;
  const [row] = await deps.db
    .update(totpSecrets)
    .set({
      failedAttempts: sql`CASE WHEN ${locks} THEN 0 ELSE ${totpSecrets.failedAttempts} + 1 END`,
      lockedUntil: sql`CASE WHEN ${locks} THEN ${lockedUntil} ELSE ${totpSecrets.lockedUntil} END`,
    })
    .where(
      and(
        eq(totpSecrets.userId, userId),
        or(isNull(totpSecrets.lockedUntil), lte(totpSecrets.lockedUntil, now)),
      ),
    )
    .returning({ lockedUntil: totpSecrets.lockedUntil });
  return row ? { locked: row.lockedUntil === lockedUntil } : null;
}

/**
 * Login step with a TOTP code or a backup code (each backup code works once).
 * Tries count per user; while locked every code is refused with `rate_limited`.
 */
export async function verifyTotpLogin(deps: Deps, userId: string, code: string) {
  const row = await findSecret(deps, userId);
  if (!row?.confirmedAt) throw invalidCode();
  const reserved = await reserveTry(deps, userId);
  if (!reserved) throw new AppError("rate_limited", "Too many wrong codes. Try again later");
  try {
    if (/^\d{6}$/.test(code)) await useTotpCode(deps, row, code);
    else await useBackupCode(deps, row, code);
  } catch (err) {
    if (reserved.locked) {
      const meta = { factor: "totp" };
      await recordAudit(deps, null, { action: "auth.lockout", targetType: "user", targetId: userId, meta });
    }
    throw err;
  }
  await deps.db
    .update(totpSecrets)
    .set({ failedAttempts: 0, lockedUntil: null })
    .where(eq(totpSecrets.userId, userId));
}
