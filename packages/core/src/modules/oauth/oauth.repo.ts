import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { oauthClients, oauthGrants, userRoles, users } from "../../db/schema/index.js";

/**
 * A consent, in one batch: the client row (first approval only), then the new grant in place of
 * the old one of the same client and user. Tokens name the grant id, so everything issued under
 * the old consent stops working.
 */
export const saveConsent = (
  db: Db,
  client: typeof oauthClients.$inferInsert,
  grant: typeof oauthGrants.$inferInsert,
) =>
  db.batch([
    db.insert(oauthClients).values(client).onConflictDoNothing(),
    db
      .delete(oauthGrants)
      .where(and(eq(oauthGrants.clientId, grant.clientId), eq(oauthGrants.userId, grant.userId))),
    db.insert(oauthGrants).values(grant),
  ]);

/** The grant with its client and user state, in one query (the check behind every token). */
export async function findGrant(db: Db, grantId: string) {
  const [row] = await db
    .select({
      grantId: oauthGrants.id,
      clientId: oauthGrants.clientId,
      userId: oauthGrants.userId,
      scopes: oauthGrants.scopes,
      grantRevokedAt: oauthGrants.revokedAt,
      clientRevokedAt: oauthClients.revokedAt,
      userStatus: users.status,
      role: userRoles.roleId,
    })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
    .innerJoin(users, eq(users.id, oauthGrants.userId))
    .innerJoin(userRoles, eq(userRoles.userId, oauthGrants.userId))
    .where(eq(oauthGrants.id, grantId))
    .limit(1);
  return row;
}

/**
 * One statement for every token exchange: when the grant's refresh hash is `expected` (or still
 * empty: a fresh code) it becomes `next` (only while the client and user are live); otherwise an
 * older token came back, so the grant is revoked. A revoked grant
 * returns no row and is not written. Returns the grant with its client and user state, like
 * `findGrant`; the caller compares `refreshHash` with `next` to tell a rotation from a reuse.
 */
export async function rotateRefresh(
  db: Db,
  grantId: string,
  expected: string | null,
  next: string,
  now: string,
) {
  const g = oauthGrants;
  const current = sql`(${g.refreshHash} IS NULL OR ${g.refreshHash} = ${expected})`;
  // A disabled user or revoked client gets no new token, so the hash must not move either.
  const live = sql`(EXISTS (SELECT 1 FROM oauth_clients WHERE id = ${g.clientId} AND revoked_at IS NULL)
    AND EXISTS (SELECT 1 FROM users WHERE id = ${g.userId} AND status = 'active'))`;
  const [row] = await db
    .update(g)
    .set({
      refreshHash: sql`CASE WHEN ${current} AND ${live} THEN ${next} ELSE ${g.refreshHash} END`,
      revokedAt: sql`CASE WHEN ${current} THEN ${g.revokedAt} ELSE coalesce(${g.revokedAt}, ${now}) END`,
    })
    .where(and(eq(g.id, grantId), isNull(g.revokedAt)))
    .returning({
      grantId: g.id,
      clientId: g.clientId,
      userId: g.userId,
      scopes: g.scopes,
      refreshHash: g.refreshHash,
      grantRevokedAt: g.revokedAt,
      clientRevokedAt: sql<string | null>`(SELECT revoked_at FROM oauth_clients WHERE id = ${g.clientId})`,
      userStatus: sql<string | null>`(SELECT status FROM users WHERE id = ${g.userId})`,
      role: sql<string | null>`(SELECT role_id FROM user_roles WHERE user_id = ${g.userId} LIMIT 1)`,
    });
  return row;
}

/** Puts back the refresh hash after a failed `Kv` write, so the client's current token still works. */
export const restoreRefresh = (db: Db, grantId: string, previous: string | null, next: string) =>
  db
    .update(oauthGrants)
    .set({ refreshHash: previous })
    .where(and(eq(oauthGrants.id, grantId), eq(oauthGrants.refreshHash, next)));

export const listLiveGrants = (db: Db, userId: string) =>
  db
    .select({ id: oauthGrants.id, clientName: oauthClients.name, createdAt: oauthGrants.createdAt })
    .from(oauthGrants)
    .innerJoin(oauthClients, eq(oauthClients.id, oauthGrants.clientId))
    .where(and(eq(oauthGrants.userId, userId), isNull(oauthGrants.revokedAt)))
    .orderBy(desc(oauthGrants.createdAt));

/** Revokes the user's live grants: one (`grantId`) or all. Returns the client ids that lost access. */
export async function revokeGrantRows(db: Db, userId: string, now: string, grantId?: string) {
  const rows = await db
    .update(oauthGrants)
    .set({ revokedAt: now })
    .where(
      and(
        eq(oauthGrants.userId, userId),
        isNull(oauthGrants.revokedAt),
        grantId === undefined ? undefined : eq(oauthGrants.id, grantId),
      ),
    )
    .returning({ clientId: oauthGrants.clientId });
  return rows.map((row) => row.clientId);
}
