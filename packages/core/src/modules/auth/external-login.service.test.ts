import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { users } from "../../db/schema/index.js";
import { audited, createAuthTestEnv, USER } from "./auth.test.helpers.js";
import {
  issueExternalLoginLink,
  linkExternalIdentity,
  signExternalLoginRequest,
  unlinkExternalIdentity,
} from "./external-login.service.js";
import { signInWithLink } from "./login-links.service.js";

const SECRET = "shared-secret-for-tests-0123456789abcdef";
const me: Actor = { type: "user", userId: USER.id, role: "editor" };
let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeEach(async () => {
  env = await createAuthTestEnv();
  await linkExternalIdentity(env.deps, me, { provider: "chat", subject: "12345" });
});

type Over = { subject?: string; issuedAt?: string; secret?: string; origin?: string };
async function request(over: Over = {}) {
  const claims = {
    provider: "chat",
    subject: over.subject ?? "12345",
    issuedAt: over.issuedAt ?? env.clock.now(),
  };
  const origin = over.origin ?? env.deps.config.adminOrigin;
  return { ...claims, signature: await signExternalLoginRequest(over.secret ?? SECRET, origin, claims) };
}
const issue = async (over: Parameters<typeof request>[0] = {}) =>
  issueExternalLoginLink(env.deps, SECRET, await request(over));
const refused = { code: "unauthenticated", message: "This sign-in request is not valid" };

describe("external one-time sign-in link", () => {
  it("issues a 10-minute single-use link for the linked user, audited", async () => {
    const link = await issue();
    expect(link.url).toContain("/admin/login/link#token=");
    expect(link.expiresAt).toBe("2026-01-01T00:10:00.000Z");
    expect(await signInWithLink(env.deps, link.token)).toMatchObject({ id: USER.id, method: "external" });
    await expect(signInWithLink(env.deps, link.token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect((await audited(env.deps, "auth.external_link"))[0]).toMatchObject({
      targetId: USER.id,
      meta: { provider: "chat" },
    });
  });

  it("refuses a replayed or older request, so a copied request gets no second link", async () => {
    const signed = await request();
    await issueExternalLoginLink(env.deps, SECRET, signed);
    await expect(issueExternalLoginLink(env.deps, SECRET, signed)).rejects.toMatchObject(refused);
    env.clock.advance(1000);
    await expect(issue()).resolves.toMatchObject({ token: expect.any(String) });
  });

  it("refuses a wrong signature, an old or future request, an unknown identity and a disabled user", async () => {
    await expect(issue({ secret: `${SECRET}x` })).rejects.toMatchObject(refused);
    await expect(issue({ issuedAt: "2025-12-31T23:54:59.000Z" })).rejects.toMatchObject(refused);
    await expect(issue({ issuedAt: "2026-01-01T00:00:06.000Z" })).rejects.toMatchObject(refused);
    await expect(issue({ subject: "999" })).rejects.toMatchObject(refused);
    await env.deps.db.update(users).set({ status: "disabled" });
    await expect(issue()).rejects.toMatchObject(refused);
    expect(await audited(env.deps, "auth.external_link")).toHaveLength(0);
  });

  it("refuses a request signed for another site that shares the secret", async () => {
    await expect(issue({ origin: "https://other-site.example.test" })).rejects.toMatchObject(refused);
  });

  it("accepts a clock a few seconds ahead", async () => {
    await expect(issue({ issuedAt: "2026-01-01T00:00:04.000Z" })).resolves.toMatchObject({
      token: expect.any(String),
    });
  });

  it("needs a long shared secret", async () => {
    const claims = { provider: "chat", subject: "1", issuedAt: env.clock.now() };
    await expect(signExternalLoginRequest("short", env.deps.config.adminOrigin, claims)).rejects.toThrow();
  });
});

describe("linking identities", () => {
  it("lets a person link and unlink their own identity, never the AI, and refuses a taken identity", async () => {
    await expect(
      linkExternalIdentity(env.deps, me, { provider: "chat", subject: "12345" }),
    ).rejects.toMatchObject({
      code: "conflict",
    });
    const ai: Actor = { type: "ai", userId: USER.id, role: "editor", clientId: "c" };
    await expect(
      linkExternalIdentity(env.deps, ai, { provider: "chat", subject: "777" }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(await unlinkExternalIdentity(env.deps, me, "chat")).toBe(true);
    expect(await unlinkExternalIdentity(env.deps, me, "chat")).toBe(false);
    await expect(issue()).rejects.toMatchObject(refused);
    expect(await audited(env.deps, "user.external_unlinked")).toHaveLength(1);
  });
});
