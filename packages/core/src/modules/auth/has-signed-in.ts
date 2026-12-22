import { eq, sql } from "drizzle-orm";
import { externalIdentities, passkeys, totpSecrets, userPasswords, users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";

/**
 * Whether the account is somebody's already: they signed in once, or have any way to sign in. From
 * then on an invite no longer opens it (ADR 0083). One query.
 */
export async function hasSignedIn(deps: Deps, userId: string): Promise<boolean> {
  const has = (
    table: typeof passkeys | typeof totpSecrets | typeof userPasswords | typeof externalIdentities,
  ) => sql`EXISTS (SELECT 1 FROM ${table} WHERE ${table.userId} = ${userId})`;
  const [row] = await deps.db
    .select({
      used: sql<number>`${users.lastLoginAt} IS NOT NULL OR ${has(userPasswords)} OR ${has(passkeys)}
        OR ${has(totpSecrets)} OR ${has(externalIdentities)}`,
    })
    .from(users)
    .where(eq(users.id, userId));
  return Boolean(row?.used);
}
