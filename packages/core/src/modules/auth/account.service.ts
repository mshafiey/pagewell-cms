import { and, desc, eq, gt, isNotNull, isNull } from "drizzle-orm";
import {
  externalIdentities,
  passkeys,
  recoveryCodes,
  sessions,
  totpSecrets,
  userPasswords,
  users,
} from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";

export type AccountOverview = {
  username: string;
  email: string | null;
  /** The name on the person's posts. */
  displayName: string;
  passkeys: { id: string; name: string; createdAt: string; lastUsedAt: string | null }[];
  totpEnabled: boolean;
  /** Removing a sign-in method asks for the password only when there is one. */
  hasPassword: boolean;
  recoveryCodesLeft: number;
  /** Providers of the identities linked for external sign-in links. */
  linkedProviders: string[];
  sessions: {
    id: string;
    createdAt: string;
    lastSeenAt: string;
    userAgent: string | null;
    current: boolean;
  }[];
};

const listPasskeys = (deps: Deps, userId: string) =>
  deps.db
    .select({
      id: passkeys.id,
      name: passkeys.name,
      createdAt: passkeys.createdAt,
      lastUsedAt: passkeys.lastUsedAt,
    })
    .from(passkeys)
    .where(eq(passkeys.userId, userId));

const listLiveSessions = (deps: Deps, userId: string) =>
  deps.db
    .select({
      id: sessions.id,
      createdAt: sessions.createdAt,
      lastSeenAt: sessions.lastSeenAt,
      userAgent: sessions.userAgent,
    })
    .from(sessions)
    .where(
      and(eq(sessions.userId, userId), isNull(sessions.revokedAt), gt(sessions.expiresAt, deps.clock.now())),
    )
    .orderBy(desc(sessions.lastSeenAt));

/** "My account": the caller's own sign-in methods and live sessions. No secrets, no hashes. */
export async function accountOverview(
  deps: Deps,
  userId: string,
  currentSessionId: string,
): Promise<AccountOverview> {
  const [keys, live, [me], totp, password, codes, linked] = await Promise.all([
    listPasskeys(deps, userId),
    listLiveSessions(deps, userId),
    deps.db
      .select({ username: users.username, email: users.email, displayName: users.displayName })
      .from(users)
      .where(eq(users.id, userId)),
    deps.db
      .select({ userId: totpSecrets.userId })
      .from(totpSecrets)
      .where(and(eq(totpSecrets.userId, userId), isNotNull(totpSecrets.confirmedAt))),
    deps.db
      .select({ userId: userPasswords.userId })
      .from(userPasswords)
      .where(eq(userPasswords.userId, userId)),
    deps.db
      .select({ hashes: recoveryCodes.codeHashes })
      .from(recoveryCodes)
      .where(eq(recoveryCodes.userId, userId)),
    deps.db
      .select({ provider: externalIdentities.provider })
      .from(externalIdentities)
      .where(eq(externalIdentities.userId, userId)),
  ]);
  return {
    username: me?.username ?? "",
    email: me?.email ?? null,
    displayName: me?.displayName ?? "",
    passkeys: keys,
    totpEnabled: totp.length > 0,
    hasPassword: password.length > 0,
    recoveryCodesLeft: codes[0]?.hashes.length ?? 0,
    linkedProviders: linked.map((l) => l.provider),
    sessions: live.map((s) => ({ ...s, current: s.id === currentSessionId })),
  };
}
