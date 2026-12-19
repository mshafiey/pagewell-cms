import { OAuthClientIdSchema, OAuthClientRegistrationSchema } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { auditLog, oauthClients } from "../../db/schema/index.js";
import type { MemoryKv } from "../../ports/kv.js";
import { createAuthTestEnv, freshSession, SECRET, T0, USER } from "../auth/auth.test.helpers.js";
import { codeOf, ORIGIN, oauthFlow, person, REDIRECT, resetOAuth } from "./oauth.test.helpers.js";
import { readClient, registerClient } from "./oauth-client.js";
import {
  decideConsent,
  listGrants,
  previewConsent,
  revokeAllGrants,
  revokeGrant,
} from "./oauth-consent.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
let kv: MemoryKv;
beforeAll(async () => {
  env = await createAuthTestEnv();
});
beforeEach(async () => {
  kv = await resetOAuth(env);
});
const { register, requestFor, connect } = oauthFlow(() => env);
const clientRows = () => env.deps.db.select().from(oauthClients);

describe("client registration (stateless)", () => {
  it("costs no database row and no Kv call: the client id carries the signed registration", async () => {
    const client = await register();
    expect(client.clientId).toMatch(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/);
    expect(await readClient(SECRET, client.clientId)).toMatchObject({
      name: "Claude",
      redirectUris: [REDIRECT],
    });
    expect(await clientRows()).toEqual([]);
    expect(kv.stats).toEqual({ reads: 0, writes: 0 });
  });

  it("the longest registration the schema allows still gives a client id under 2,000 chars", async () => {
    const uri = `https://a.example/${"p".repeat(300 - 18)}`;
    const input = { client_name: "名".repeat(80), redirect_uris: [uri, uri, uri] };
    expect(OAuthClientRegistrationSchema.safeParse(input).success).toBe(true);
    const { clientId } = await registerClient(SECRET, input, T0);
    expect(clientId.length).toBeLessThan(2000);
    expect(OAuthClientIdSchema.safeParse(clientId).success).toBe(true);
  });

  it("refuses a client id it did not sign", async () => {
    const { clientId } = await register();
    const [payload, signature] = clientId.split(".");
    const foreign = await registerClient(
      "another-secret-0123456789abcdef",
      { redirect_uris: [REDIRECT] },
      T0,
    );
    for (const forged of [`${payload}A.${signature}`, `${payload}.${"0".repeat(64)}`, foreign.clientId]) {
      expect(await readClient(SECRET, forged)).toBeNull();
      await expect(previewConsent(env.deps, await requestFor(forged))).rejects.toMatchObject({
        code: "validation",
      });
    }
  });
});

describe("consent", () => {
  it("shows the app name and where the code will go", async () => {
    const client = await register();
    expect(await previewConsent(env.deps, await requestFor(client.clientId))).toEqual({
      clientName: "Claude",
      redirectHost: "app.example.test",
      scopes: ["ai_assistant"],
    });
  });

  it("never redirects to an address the client did not register", async () => {
    const client = await register();
    const request = { ...(await requestFor(client.clientId)), redirect_uri: "https://evil.example/cb" };
    await expect(previewConsent(env.deps, request)).rejects.toMatchObject({ code: "validation" });
    await expect(
      decideConsent(env.deps, person, freshSession(env.deps), { ...request, approve: true }),
    ).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("refuses a request for another site's resource", async () => {
    const client = await register();
    const other = { ...(await requestFor(client.clientId)), resource: "https://other.example.test/mcp" };
    await expect(previewConsent(env.deps, other)).rejects.toMatchObject({ code: "validation" });
    await previewConsent(env.deps, { ...other, resource: `${ORIGIN}/mcp` });
  });

  it("approve: client row, grant, audit entry and a one-time code; state and issuer come back", async () => {
    const { redirectTo } = await connect();
    const url = new URL(redirectTo);
    expect(url.origin + url.pathname).toBe(REDIRECT);
    expect(url.searchParams.get("state")).toBe("xyz");
    expect(url.searchParams.get("iss")).toBe(ORIGIN);
    expect(url.searchParams.get("code")).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(await listGrants(env.deps, USER.id)).toMatchObject([{ clientName: "Claude", createdAt: T0 }]);
    const [client] = await clientRows();
    const audit = await env.deps.db.select().from(auditLog).where(eq(auditLog.action, "oauth.grant"));
    expect(audit.at(-1)).toMatchObject({ actorId: USER.id, targetId: client?.id, viaAi: false });
    // The code itself is never stored: the Kv key is its hash.
    expect(JSON.stringify([...kv.data])).not.toContain(codeOf(redirectTo));
  });

  it("approving the same client again keeps one client row and one grant", async () => {
    const { request } = await connect();
    await decideConsent(env.deps, person, freshSession(env.deps), { ...request, approve: true });
    expect(await clientRows()).toHaveLength(1);
    expect(await listGrants(env.deps, USER.id)).toHaveLength(1);
  });

  it("deny: goes back with access_denied and stores nothing", async () => {
    const client = await register();
    const input = { ...(await requestFor(client.clientId)), approve: false };
    const url = new URL((await decideConsent(env.deps, person, freshSession(env.deps), input)).redirectTo);
    expect(url.searchParams.get("error")).toBe("access_denied");
    expect(url.searchParams.get("code")).toBeNull();
    expect(await clientRows()).toEqual([]);
    expect(kv.stats.writes).toBe(0);
  });

  it("approving needs a recent sign-in; saying no does not", async () => {
    const client = await register();
    const request = await requestFor(client.clientId);
    const old = { userId: USER.id, createdAt: "2025-12-31T00:00:00.000Z" };
    const approve = decideConsent(env.deps, person, old, { ...request, approve: true });
    await expect(approve).rejects.toMatchObject({ code: "forbidden" });
    const deny = await decideConsent(env.deps, person, old, { ...request, approve: false });
    expect(new URL(deny.redirectTo).searchParams.get("error")).toBe("access_denied");
  });

  it("an AI actor cannot approve or revoke", async () => {
    const { request } = await connect();
    const ai: Actor = { type: "ai", userId: USER.id, role: "editor", clientId: "c" };
    const [grant] = await listGrants(env.deps, USER.id);
    const approve = decideConsent(env.deps, ai, freshSession(env.deps), { ...request, approve: true });
    await expect(approve).rejects.toMatchObject({ code: "forbidden" });
    await expect(revokeGrant(env.deps, ai, grant?.id as string)).rejects.toMatchObject({ code: "forbidden" });
    await expect(revokeAllGrants(env.deps, ai)).rejects.toMatchObject({ code: "forbidden" });
  });

  it("nobody can revoke another person's grant", async () => {
    await connect();
    const [grant] = await listGrants(env.deps, USER.id);
    const other: Actor = { type: "user", userId: "01JC00000000000000000000U2", role: "owner" };
    await expect(revokeGrant(env.deps, other, grant?.id as string)).rejects.toMatchObject({
      code: "not_found",
    });
    await expect(revokeGrant(env.deps, person, "")).rejects.toMatchObject({ code: "not_found" });
    expect(await revokeAllGrants(env.deps, other)).toBe(0);
    expect(await listGrants(env.deps, USER.id)).toHaveLength(1);
  });
});
