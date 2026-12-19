// Test-only: the OAuth flow as a client and a signed-in person would drive it, over the auth test env.
import type { OAuthAuthorizeRequest } from "@pagewell/schemas";
import { expect } from "vitest";
import type { Actor } from "../../actor.js";
import { oauthClients, oauthGrants } from "../../db/schema/index.js";
import { memoryKv } from "../../ports/kv.js";
import { type createAuthTestEnv, freshSession, SECRET, T0, USER } from "../auth/auth.test.helpers.js";
import { sha256Base64Url } from "../auth/crypto.js";
import { registerClient } from "./oauth-client.js";
import { decideConsent } from "./oauth-consent.service.js";
import { exchangeToken } from "./oauth-tokens.service.js";

/** The admin origin `createTestDeps` uses. */
export const ORIGIN = "https://admin.example.test";
export const REDIRECT = "https://app.example.test/oauth/callback";
export const VERIFIER = "v".repeat(43);
export const person: Actor = { type: "user", userId: USER.id, role: "editor" };

export const codeOf = (redirectTo: string) => new URL(redirectTo).searchParams.get("code") as string;
export const refused = (code: string) => expect.objectContaining({ name: "OAuthError", code });

type AuthEnv = Awaited<ReturnType<typeof createAuthTestEnv>>;

/** Fresh clock, `Kv` and OAuth tables for one test. Returns the `Kv` so the test can count writes. */
export async function resetOAuth(env: AuthEnv) {
  env.clock.set(T0);
  const kv = memoryKv(env.clock);
  env.deps.kv = kv;
  await env.deps.db.delete(oauthGrants);
  await env.deps.db.delete(oauthClients);
  return kv;
}

export function oauthFlow(env: () => AuthEnv) {
  const register = (name = "Claude") =>
    registerClient(SECRET, { client_name: name, redirect_uris: [REDIRECT] }, env().deps.clock.now());
  const requestFor = async (clientId: string): Promise<OAuthAuthorizeRequest> => ({
    response_type: "code",
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_challenge: await sha256Base64Url(VERIFIER),
    code_challenge_method: "S256",
    state: "xyz",
  });
  /** Register, approve, and return what the client now holds. */
  const connect = async () => {
    const client = await register();
    const request = await requestFor(client.clientId);
    const { redirectTo } = await decideConsent(env().deps, person, freshSession(env().deps), {
      ...request,
      approve: true,
    });
    return { client, request, code: codeOf(redirectTo), redirectTo };
  };
  const redeem = (clientId: string, code: string, verifier = VERIFIER) =>
    exchangeToken(env().deps, {
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      redirect_uri: REDIRECT,
      code_verifier: verifier,
    });
  const refreshWith = (clientId: string, refreshToken: string) =>
    exchangeToken(env().deps, {
      grant_type: "refresh_token",
      refresh_token: refreshToken,
      client_id: clientId,
    });
  const tokens = async () => {
    const { client, code } = await connect();
    return { client, ...(await redeem(client.clientId, code)) };
  };
  return { register, requestFor, connect, redeem, refreshWith, tokens };
}
