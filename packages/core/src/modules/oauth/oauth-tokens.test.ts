import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, oauthClients, oauthGrants, users } from "../../db/schema/index.js";
import type { MemoryKv } from "../../ports/kv.js";
import { createAuthTestEnv, freshSession, T0, USER } from "../auth/auth.test.helpers.js";
import { signAccessToken } from "./access-token.js";
import {
  codeOf,
  ORIGIN,
  oauthFlow,
  person,
  REDIRECT,
  refused,
  resetOAuth,
  VERIFIER,
} from "./oauth.test.helpers.js";
import { clientRowId } from "./oauth-client.js";
import { decideConsent, listGrants, revokeAllGrants, revokeGrant } from "./oauth-consent.service.js";
import {
  ACCESS_TOKEN_TTL_S,
  exchangeToken,
  REFRESH_TOKEN_TTL_S,
  verifyAccessToken,
} from "./oauth-tokens.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
let kv: MemoryKv;
beforeAll(async () => {
  env = await createAuthTestEnv();
});
beforeEach(async () => {
  kv = await resetOAuth(env);
});
const { register, requestFor, connect, redeem, refreshWith, tokens } = oauthFlow(() => env);
const verify = (token: string) => verifyAccessToken(env.deps, token);
const grantId = async () => (await listGrants(env.deps, USER.id))[0]?.id as string;

describe("token endpoint", () => {
  it("code + verifier → tokens for the AI actor, with 2 Kv writes for the whole flow", async () => {
    const issued = await tokens();
    expect(issued).toMatchObject({
      token_type: "Bearer",
      expires_in: ACCESS_TOKEN_TTL_S,
      scope: "ai_assistant",
    });
    const [client] = await env.deps.db.select().from(oauthClients);
    expect(await verify(issued.access_token)).toEqual({
      type: "ai",
      userId: USER.id,
      role: "editor",
      clientId: client?.id,
      grantId: expect.any(String),
    });
    expect(kv.stats.writes).toBe(2);
    // The used code is gone; the refresh token stays for its lifetime.
    const lifetimes = [...kv.data.values()].map((e) => ((e.expiresAt ?? 0) - Date.parse(T0)) / 1000);
    expect(lifetimes).toEqual([REFRESH_TOKEN_TTL_S]);
  });

  it("PKCE failure: a wrong verifier gets nothing and burns the code", async () => {
    const { client, code } = await connect();
    await expect(redeem(client.clientId, code, "w".repeat(43))).rejects.toEqual(refused("invalid_grant"));
    await expect(redeem(client.clientId, code)).rejects.toEqual(refused("invalid_grant"));
  });

  it("a code works once, only for its client, and only for 60 seconds", async () => {
    const first = await connect();
    await redeem(first.client.clientId, first.code);
    await expect(redeem(first.client.clientId, first.code)).rejects.toEqual(refused("invalid_grant"));

    const second = await connect();
    const stranger = await register("Stranger");
    await expect(redeem(stranger.clientId, second.code)).rejects.toEqual(refused("invalid_grant"));

    const third = await connect();
    env.clock.advance(61_000);
    await expect(redeem(third.client.clientId, third.code)).rejects.toEqual(refused("invalid_grant"));
  });

  it("refuses a token request for another resource", async () => {
    const { client, code } = await connect();
    const request = {
      grant_type: "authorization_code" as const,
      code,
      client_id: client.clientId,
      redirect_uri: REDIRECT,
      code_verifier: VERIFIER,
      resource: "https://other.example.test",
    };
    await expect(exchangeToken(env.deps, request)).rejects.toEqual(refused("invalid_target"));
    await exchangeToken(env.deps, { ...request, resource: `${ORIGIN}/mcp` });
  });

  it("refresh rotates: the old refresh token stops working, and only for its own client", async () => {
    const { client, refresh_token } = await tokens();
    const stranger = await register("Stranger");
    await expect(refreshWith(stranger.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
    const next = await refreshWith(client.clientId, refresh_token);
    expect(next.refresh_token).not.toBe(refresh_token);
    await verify(next.access_token);
    const third = await refreshWith(client.clientId, next.refresh_token);
    await refreshWith(client.clientId, third.refresh_token);
  });

  it("reuse: an older refresh token revokes the grant (the app must connect again), and is audited", async () => {
    const { client, refresh_token } = await tokens();
    const next = await refreshWith(client.clientId, refresh_token);
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
    await expect(verify(next.access_token)).rejects.toEqual(refused("invalid_token"));
    await expect(refreshWith(client.clientId, next.refresh_token)).rejects.toEqual(refused("invalid_grant"));
    expect(await listGrants(env.deps, USER.id)).toEqual([]);
    const audit = await env.deps.db.select().from(auditLog).where(eq(auditLog.action, "oauth.token_reuse"));
    expect(audit).toEqual([
      expect.objectContaining({
        actorType: "system",
        targetType: "oauth_client",
        targetId: await clientRowId(client.clientId),
      }),
    ]);
  });

  it("a grant with no refresh hash yet accepts its current token", async () => {
    const { client, refresh_token } = await tokens();
    await env.deps.db.update(oauthGrants).set({ refreshHash: null });
    const next = await refreshWith(client.clientId, refresh_token);
    await refreshWith(client.clientId, next.refresh_token);
  });

  it("budget: a refresh is one database statement and one Kv write", async () => {
    const { client, refresh_token } = await tokens();
    const writes = kv.stats.writes;
    env.queries.length = 0;
    await refreshWith(client.clientId, refresh_token);
    expect(env.queries).toHaveLength(1);
    expect(kv.stats.writes - writes).toBe(1);
  });

  it("a failed Kv write (a daily quota) does not strand the client: the old refresh token still works", async () => {
    const { client, refresh_token } = await tokens();
    const working = env.deps.kv;
    env.deps.kv = { ...working, put: () => Promise.reject(new Error("kv quota")) };
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toThrow("kv quota");
    env.deps.kv = working;
    await refreshWith(client.clientId, refresh_token);
  });

  it("a refresh token expires after 30 days", async () => {
    const { client, refresh_token } = await tokens();
    env.clock.advance(REFRESH_TOKEN_TTL_S * 1000 + 1000);
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
  });
});

describe("refused token requests are logged with the reason, never with what was sent", () => {
  const logged = () => {
    const lines: { message: string; fields: unknown }[] = [];
    env.deps.log = { ...env.deps.log, warn: (message, fields) => lines.push({ message, fields }) };
    return lines;
  };
  const reasonOf = async (attempt: () => Promise<unknown>) => {
    const lines = logged();
    await expect(attempt()).rejects.toMatchObject({ name: "OAuthError" });
    expect(lines).toHaveLength(1);
    expect(lines[0]?.message).toBe("oauth.token_refused");
    return lines[0]?.fields;
  };
  const codeRequest = (clientId: string, code: string) => ({
    grant_type: "authorization_code" as const,
    code,
    client_id: clientId,
    redirect_uri: REDIRECT,
    code_verifier: VERIFIER,
  });
  const byCode = (reason: string) => ({ reason, grantType: "authorization_code" });

  it("no_code: an unknown, used or expired code", async () => {
    const { client, code } = await connect();
    expect(await reasonOf(() => redeem(client.clientId, "x".repeat(43)))).toEqual(byCode("no_code"));
    await redeem(client.clientId, code);
    expect(await reasonOf(() => redeem(client.clientId, code))).toEqual(byCode("no_code"));
  });

  it("redirect_mismatch, pkce_fail, client_mismatch, bad_resource", async () => {
    const a = await connect();
    const moved = {
      ...codeRequest(a.client.clientId, a.code),
      redirect_uri: "https://app.example.test/other",
    };
    expect(await reasonOf(() => exchangeToken(env.deps, moved))).toEqual(byCode("redirect_mismatch"));

    const b = await connect();
    expect(await reasonOf(() => redeem(b.client.clientId, b.code, "w".repeat(43)))).toEqual(
      byCode("pkce_fail"),
    );

    const c = await connect();
    const stranger = await register("Stranger");
    expect(await reasonOf(() => redeem(stranger.clientId, c.code))).toEqual(byCode("client_mismatch"));

    const d = await connect();
    const elsewhere = { ...codeRequest(d.client.clientId, d.code), resource: "https://other.example.test" };
    expect(await reasonOf(() => exchangeToken(env.deps, elsewhere))).toEqual(byCode("bad_resource"));
  });

  it("no_refresh and grant_gone (an older refresh token); the line holds no code, token or verifier", async () => {
    const { client, refresh_token } = await tokens();
    const byRefresh = (reason: string) => ({ reason, grantType: "refresh_token" });
    expect(await reasonOf(() => refreshWith(client.clientId, "x".repeat(43)))).toEqual(
      byRefresh("no_refresh"),
    );
    await refreshWith(client.clientId, refresh_token);
    const fields = await reasonOf(() => refreshWith(client.clientId, refresh_token));
    expect(fields).toEqual(byRefresh("grant_gone"));
    expect(JSON.stringify(fields)).not.toContain(refresh_token);
  });

  it("a good request logs nothing", async () => {
    const { client, code } = await connect();
    const lines = logged();
    await redeem(client.clientId, code);
    expect(lines).toEqual([]);
  });
});

describe("access token", () => {
  it("expired token is refused", async () => {
    const { access_token } = await tokens();
    env.clock.advance(ACCESS_TOKEN_TTL_S * 1000 - 1000);
    await verify(access_token);
    env.clock.advance(1000);
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
  });

  it("revoked token: revoking the grant ends access and refresh at once, and is audited", async () => {
    const { client, access_token, refresh_token } = await tokens();
    const id = await grantId();
    await revokeGrant(env.deps, person, id);
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
    expect(await listGrants(env.deps, USER.id)).toEqual([]);
    const audit = await env.deps.db.select().from(auditLog).where(eq(auditLog.action, "oauth.revoke"));
    expect(audit.at(-1)).toMatchObject({ actorId: USER.id, targetType: "oauth_client" });
    await expect(revokeGrant(env.deps, person, id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("sign out everywhere: every app of the person loses access", async () => {
    const { access_token } = await tokens();
    expect(await revokeAllGrants(env.deps, person)).toBe(1);
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
    expect(await revokeAllGrants(env.deps, person)).toBe(0);
  });

  it("wrong scope: a grant without ai_assistant is refused as insufficient_scope", async () => {
    const { access_token } = await tokens();
    await env.deps.db.update(oauthGrants).set({ scopes: ["other"] });
    await expect(verify(access_token)).rejects.toEqual(refused("insufficient_scope"));
  });

  it("a new consent kills the tokens of the old one, even after a revoke", async () => {
    const { client, access_token, refresh_token } = await tokens();
    await revokeGrant(env.deps, person, await grantId());
    const again = { ...(await requestFor(client.clientId)), approve: true };
    const { redirectTo } = await decideConsent(env.deps, person, freshSession(env.deps), again);
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
    await verify((await redeem(client.clientId, codeOf(redirectTo))).access_token);
  });

  it("a disabled user or a revoked client loses access, and cannot get new tokens", async () => {
    const { client, access_token, refresh_token } = await tokens();
    await env.deps.db.update(oauthClients).set({ revokedAt: T0 });
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
    await expect(refreshWith(client.clientId, refresh_token)).rejects.toEqual(refused("invalid_grant"));
    await env.deps.db.update(oauthClients).set({ revokedAt: null });
    await env.deps.db.update(users).set({ status: "disabled" }).where(eq(users.id, USER.id));
    await expect(verify(access_token)).rejects.toEqual(refused("invalid_token"));
    await env.deps.db.update(users).set({ status: "active" }).where(eq(users.id, USER.id));
    // The refused tries did not move the refresh slot: the app's token still works, no false reuse alarm.
    await refreshWith(client.clientId, refresh_token);
  });

  it("refuses forged and altered tokens, and a client id is not an access token", async () => {
    const { client, access_token } = await tokens();
    const claims = { grantId: await grantId(), expiresAt: "2099-01-01T00:00:00.000Z" };
    const [payload, signature] = access_token.split(".");
    const forged = [
      await signAccessToken("another-secret-0123456789abcdef", claims),
      `${payload}x.${signature}`,
      `${payload}.${"0".repeat(64)}`,
      payload as string,
      client.clientId,
      "",
      "a.b.c",
    ];
    for (const token of forged) await expect(verify(token)).rejects.toEqual(refused("invalid_token"));
  });
});
