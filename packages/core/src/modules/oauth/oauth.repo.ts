import { and, eq, isNull } from "drizzle-orm";
import type { Db } from "../../db/db.js";
import { oauthGrants } from "../../db/schema/index.js";

/** Revokes the user's live grants: one (`grantId`) or all. Returns the client ids that lost access. */
export async function revokeGrantRows(
  db: Db,
  userId: string,
  now: string,
  grantId?: string,
): Promise<string[]> {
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
