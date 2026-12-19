import { and, eq } from "drizzle-orm";
import { users } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";

export type AuthUser = { id: string; username: string; displayName: string };

/** The active user behind an id we already trust (the signed-in session's user), e.g. to register a passkey. */
export async function requireActiveUser(deps: Deps, userId: string): Promise<AuthUser> {
  const [user] = await deps.db
    .select({ id: users.id, username: users.username, displayName: users.displayName })
    .from(users)
    .where(and(eq(users.id, userId), eq(users.status, "active")))
    .limit(1);
  if (!user) throw new AppError("unauthenticated", "No active account for this identity");
  return user;
}
