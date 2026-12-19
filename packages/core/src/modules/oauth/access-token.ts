import { readBlob, signBlob } from "../auth/signed-blob.js";

// Stateless access token: issuing one costs no storage write. It names only the grant; the user,
// the client and the role are read from the database on every request, so a revoke works at once.

const PURPOSE = "oauth-access-v1";

export type AccessClaims = { grantId: string; expiresAt: string };

export const signAccessToken = (secret: string, claims: AccessClaims) => signBlob(secret, PURPOSE, claims);

/** The claims of a token we signed that has not expired at `now`; null for anything else. */
export async function readAccessToken(
  secret: string,
  token: string,
  now: string,
): Promise<AccessClaims | null> {
  const claims = await readBlob<AccessClaims>(secret, PURPOSE, token);
  return claims && claims.expiresAt > now ? claims : null;
}
