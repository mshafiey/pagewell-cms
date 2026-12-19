import { and, eq, isNull, lt, lte, or, type SQL, sql } from "drizzle-orm";
import { type BatchStatement, runBatch } from "../../db/db.js";
import { auditLog, loginFailures, userPasswords } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { ipRateKey } from "../../rate-key.js";
import { hashIp } from "./crypto.js";

// Limits on password guessing. There is no long lock: a stranger who knows the owner's username
// must not be able to keep the owner out.
// - Per account: the first FREE_TRIES tries are free; then each try waits longer (1 s up to 1 min).
//   The try is reserved before the hash (a guarded UPDATE), so parallel guesses cannot all slip in
//   before the count lands.
// - Per network: after IP_MAX_FAILURES failed sign-ins in IP_WINDOW_MS, no password sign-in from
//   that IP (IPv6: its /64) until the window ends. This is what stops a guesser who waits.

export const FREE_TRIES = 5;
const DELAYS_S = [1, 2, 4, 8, 15, 30, 60] as const;
export const IP_MAX_FAILURES = 30;
export const IP_WINDOW_MS = 60 * 60 * 1000;

const plusSeconds = (iso: string, s: number) => new Date(Date.parse(iso) + s * 1000).toISOString();

/** When the try after try number `next` may start: none before FREE_TRIES, then growing. */
function waitUntil(now: string, next: SQL): SQL {
  const steps = DELAYS_S.map((s, i) => sql`WHEN ${FREE_TRIES + i} THEN ${plusSeconds(now, s)}`);
  const longest = plusSeconds(now, DELAYS_S[DELAYS_S.length - 1] ?? 60);
  return sql`CASE WHEN ${next} < ${FREE_TRIES} THEN NULL ELSE CASE ${next} ${sql.join(steps, sql` `)} ELSE ${longest} END END`;
}

/**
 * Counts one try for the account before its password is checked. False when the account must
 * still wait (or `userId` is null: the same statement runs and matches nothing).
 */
export async function reservePasswordTry(deps: Deps, userId: string | null): Promise<boolean> {
  const now = deps.clock.now();
  const next = sql`${userPasswords.failedAttempts} + 1`;
  const reserved = await deps.db
    .update(userPasswords)
    .set({ failedAttempts: next, lockedUntil: waitUntil(now, next) })
    .where(
      and(
        eq(userPasswords.userId, userId ?? ""),
        or(isNull(userPasswords.lockedUntil), lte(userPasswords.lockedUntil, now)),
      ),
    )
    .returning({ userId: userPasswords.userId });
  return reserved.length > 0;
}

/** The keyed hash of the caller's network, the key of the per-IP count. */
export const networkKey = (deps: Pick<Deps, "config">, ip: string | undefined) =>
  hashIp(deps.config.authSecret, ipRateKey(ip));

/** Refuses a network with too many failed sign-ins in the current window. */
export async function assertNetworkMayTry(deps: Deps, ipHash: string): Promise<void> {
  const cutoff = new Date(Date.parse(deps.clock.now()) - IP_WINDOW_MS).toISOString();
  const [row] = await deps.db
    .select({ failures: loginFailures.failures, windowStart: loginFailures.windowStart })
    .from(loginFailures)
    .where(eq(loginFailures.ipHash, ipHash))
    .limit(1);
  if (row && row.windowStart > cutoff && row.failures >= IP_MAX_FAILURES) {
    throw new AppError("rate_limited", "Too many failed sign-ins from this network. Try again later");
  }
}

/** One more failure for the network (a new window when the old one ended) and old rows removed. */
function countNetworkFailure(deps: Deps, ipHash: string): BatchStatement[] {
  const now = deps.clock.now();
  const cutoff = new Date(Date.parse(now) - IP_WINDOW_MS).toISOString();
  const ended = sql`${loginFailures.windowStart} <= ${cutoff}`;
  return [
    deps.db
      .insert(loginFailures)
      .values({ ipHash, failures: 1, windowStart: now })
      .onConflictDoUpdate({
        target: loginFailures.ipHash,
        set: {
          failures: sql`CASE WHEN ${ended} THEN 1 ELSE ${loginFailures.failures} + 1 END`,
          windowStart: sql`CASE WHEN ${ended} THEN ${now} ELSE ${loginFailures.windowStart} END`,
        },
      }),
    deps.db.delete(loginFailures).where(lt(loginFailures.windowStart, cutoff)),
  ];
}

/**
 * The audit row when this failure was the last free try (the waiting starts). An `INSERT … SELECT`
 * that matches no row for unknown accounts, so every failure runs the same statements: an extra
 * write only for real accounts would tell a stranger the account exists.
 */
function delayAudit(deps: Deps, userId: string | null): BatchStatement {
  const mine = eq(userPasswords.userId, userId ?? "");
  // Columns in table order (Drizzle's rule for INSERT … SELECT).
  return deps.db.insert(auditLog).select(
    deps.db
      .select({
        id: sql<string>`${deps.ids.newId()}`.as("id"),
        actorType: sql<"system">`'system'`.as("actor_type"),
        actorId: sql<null>`NULL`.as("actor_id"),
        action: sql<string>`'auth.login_delayed'`.as("action"),
        targetType: sql<string>`'user'`.as("target_type"),
        targetId: userPasswords.userId,
        viaAi: sql<boolean>`0`.as("via_ai"),
        ipHash: sql<null>`NULL`.as("ip_hash"),
        meta: sql<Record<string, unknown>>`${JSON.stringify({ factor: "password" })}`.as("meta"),
        createdAt: sql<string>`${deps.clock.now()}`.as("created_at"),
      })
      .from(userPasswords)
      .where(and(mine, eq(userPasswords.failedAttempts, FREE_TRIES))),
  );
}

/** After a failed check: the audit row at the last free try and, for a sign-in, the network count. */
export async function recordPasswordFailure(deps: Deps, userId: string | null, ipHash: string | null) {
  const network = ipHash === null ? [] : countNetworkFailure(deps, ipHash);
  await runBatch(deps.db, [delayAudit(deps, userId), ...network]);
}

/** After a correct password: the count starts again (and `hash`, when given, replaces the old one). */
export async function clearPasswordTries(deps: Deps, userId: string, hash?: string): Promise<void> {
  await deps.db
    .update(userPasswords)
    .set({ failedAttempts: 0, lockedUntil: null, ...(hash && { hash, updatedAt: deps.clock.now() }) })
    .where(eq(userPasswords.userId, userId));
}
