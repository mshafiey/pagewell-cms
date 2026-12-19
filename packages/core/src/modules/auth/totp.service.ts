import { and, eq, isNotNull, isNull, lt, or, sql } from "drizzle-orm";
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

/**
 * Starts (or restarts) TOTP enrolment. The secret and backup codes are shown once; only the encrypted
 * secret and HMACs of the codes are stored. A confirmed TOTP cannot be replaced here.
 */
export async function enrollTotp(deps: Deps, user: { id: string; username: string }) {
  const existing = await findSecret(deps, user.id);
  if (existing?.confirmedAt) throw new AppError("conflict", "TOTP is already set up");
  const raw = randomBytes(20);
  const backupCodes = Array.from({ length: BACKUP_CODES }, newOneTimeCode);
  const row = {
    secretEnc: await encryptSecret(deps.config.authSecret, raw),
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
  const key = await decryptSecret(deps.config.authSecret, row.secretEnc);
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

/** Finishes enrolment with the first valid code from the app. */
export async function confirmTotp(deps: Deps, userId: string, code: string) {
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

/** One more wrong code; the 5th in a row locks login codes for 15 minutes (counter starts again). */
async function recordFailure(deps: Deps, userId: string) {
  const lockedUntil = new Date(Date.parse(deps.clock.now()) + LOCK_MS).toISOString();
  const locks = sql`${totpSecrets.failedAttempts} + 1 >= ${MAX_FAILED_ATTEMPTS}`;
  const updated = await deps.db
    .update(totpSecrets)
    .set({
      failedAttempts: sql`CASE WHEN ${locks} THEN 0 ELSE ${totpSecrets.failedAttempts} + 1 END`,
      lockedUntil: sql`CASE WHEN ${locks} THEN ${lockedUntil} ELSE ${totpSecrets.lockedUntil} END`,
    })
    .where(eq(totpSecrets.userId, userId))
    .returning({ lockedUntil: totpSecrets.lockedUntil });
  if (updated[0]?.lockedUntil === lockedUntil) {
    await recordAudit(deps, null, {
      action: "auth.lockout",
      targetType: "user",
      targetId: userId,
      meta: { factor: "totp" },
    });
  }
}

/**
 * Login step with a TOTP code or a backup code (each backup code works once).
 * Wrong codes count per user; while locked every code is refused with `rate_limited`.
 */
export async function verifyTotpLogin(deps: Deps, userId: string, code: string) {
  const row = await findSecret(deps, userId);
  if (!row?.confirmedAt) throw invalidCode();
  if (row.lockedUntil && row.lockedUntil > deps.clock.now()) {
    throw new AppError("rate_limited", "Too many wrong codes. Try again later");
  }
  try {
    if (/^\d{6}$/.test(code)) await useTotpCode(deps, row, code);
    else await useBackupCode(deps, row, code);
  } catch (err) {
    await recordFailure(deps, userId);
    throw err;
  }
  if (row.failedAttempts > 0) {
    await deps.db.update(totpSecrets).set({ failedAttempts: 0 }).where(eq(totpSecrets.userId, userId));
  }
}
