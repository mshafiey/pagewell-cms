import { and, eq, lte, or } from "drizzle-orm";
import { authChallenges } from "../../db/schema/index.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";

export const CHALLENGE_TTL_MS = 5 * 60 * 1000;
type Purpose = "register" | "login";

/**
 * Stores a WebAuthn challenge for one user and purpose. In the same batch it removes expired rows and
 * this user's earlier challenge for the purpose, so repeated calls cannot grow the table.
 */
export async function saveChallenge(deps: Deps, purpose: Purpose, userId: string, challenge: string) {
  const now = deps.clock.now();
  const id = deps.ids.newId();
  const expiresAt = new Date(Date.parse(now) + CHALLENGE_TTL_MS).toISOString();
  await deps.db.batch([
    deps.db
      .delete(authChallenges)
      .where(
        or(
          lte(authChallenges.expiresAt, now),
          and(eq(authChallenges.userId, userId), eq(authChallenges.purpose, purpose)),
        ),
      ),
    deps.db.insert(authChallenges).values({ id, purpose, userId, challenge, expiresAt }),
  ]);
  return id;
}

/**
 * Takes a challenge out of the store. `DELETE … RETURNING` is atomic, so of two requests with the
 * same challenge id only one gets it (no replay). Wrong user, purpose or an expired row → `unauthenticated`.
 */
export async function consumeChallenge(deps: Deps, purpose: Purpose, userId: string, id: string) {
  const [row] = await deps.db
    .delete(authChallenges)
    .where(
      and(eq(authChallenges.id, id), eq(authChallenges.purpose, purpose), eq(authChallenges.userId, userId)),
    )
    .returning({ challenge: authChallenges.challenge, expiresAt: authChallenges.expiresAt });
  if (!row || row.expiresAt <= deps.clock.now()) {
    throw new AppError("unauthenticated", "Challenge expired or already used");
  }
  return row.challenge;
}
