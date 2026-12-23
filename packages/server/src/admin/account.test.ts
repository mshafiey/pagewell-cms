import { describe, expect, it } from "vitest";
import { clientFor, createTestPlatform, OWNER, sessionCookieOf, setUpOwner } from "../server.test-utils.js";
import { createAdminApp } from "./app.js";

const app = createAdminApp();
const NEW_PASSWORD = "another long password for tests";

async function withOwner(extra: { email?: string } = {}) {
  const platform = await createTestPlatform();
  const call = clientFor(app, platform);
  const owner = await setUpOwner(call, platform, extra);
  return { platform, call, owner };
}

describe("admin API: the person's account", () => {
  it("shows the account overview without secrets", async () => {
    const { call, owner } = await withOwner();
    const res = await call("GET", "/api/admin/auth/account", { cookie: owner.cookie });
    const body = (await res.json()) as Record<string, unknown>;
    expect(body).toMatchObject({ username: OWNER.username, recoveryCodesLeft: 10, hasPassword: true });
    expect(JSON.stringify(body)).not.toMatch(/hash|token/i);
  });

  it("signs out one session and clears the cookie", async () => {
    const { call, owner } = await withOwner();
    const res = await call("POST", "/api/admin/auth/logout", { cookie: owner.cookie });
    expect(res.status).toBe(204);
    expect(res.headers.get("set-cookie")).toMatch(/__Host-pw_session=;.*Max-Age=0/);
    expect((await call("GET", "/api/admin/auth/me", { cookie: owner.cookie })).status).toBe(401);
  });

  it("signs out everywhere", async () => {
    const { call, owner } = await withOwner();
    const other = await call("POST", "/api/admin/auth/login", {
      body: { login: OWNER.username, password: OWNER.password, captchaToken: "pass" },
    });
    const second = sessionCookieOf(other) as string;
    const res = await call("POST", "/api/admin/auth/logout-all", { cookie: second });
    expect(await res.json()).toEqual({ revoked: 2, apps: 0 });
    expect((await call("GET", "/api/admin/auth/me", { cookie: owner.cookie })).status).toBe(401);
    expect((await call("GET", "/api/admin/auth/me", { cookie: second })).status).toBe(401);
  });

  it("changes the password, keeps this session and emails a notice after the answer", async () => {
    const { platform, call, owner } = await withOwner({ email: "owner@example.test" });
    const body = { currentPassword: OWNER.password, newPassword: NEW_PASSWORD };
    const res = await call("POST", "/api/admin/auth/password/change", { cookie: owner.cookie, body });
    expect(res.status).toBe(204);
    await platform.background.settle();
    expect(platform.email.outbox.at(-1)?.to).toBe("owner@example.test");
    expect((await call("GET", "/api/admin/auth/me", { cookie: owner.cookie })).status).toBe(200);
  });

  it("refuses a password change in an old sign-in", async () => {
    const { platform, call, owner } = await withOwner();
    platform.clock.advance(60 * 60 * 1000);
    const body = { currentPassword: OWNER.password, newPassword: NEW_PASSWORD };
    const res = await call("POST", "/api/admin/auth/password/change", { cookie: owner.cookie, body });
    expect(res.status).toBe(403);
  });

  it("makes a new set of recovery codes, shown once", async () => {
    const { call, owner } = await withOwner();
    const res = await call("POST", "/api/admin/auth/recovery-codes", { cookie: owner.cookie });
    const { recoveryCodes } = (await res.json()) as { recoveryCodes: string[] };
    expect(recoveryCodes).toHaveLength(10);
    expect(recoveryCodes).not.toEqual(owner.recoveryCodes);
  });

  it("refuses passkey login options for a forged ticket", async () => {
    const { call } = await withOwner();
    const res = await call("POST", "/api/admin/auth/passkey/login/options", {
      body: { ticket: "x".repeat(40) },
    });
    expect([400, 401]).toContain(res.status);
  });
});

describe("admin API: people, settings and audit", () => {
  it("invites a person, returns the link, and the link sets the first password and signs in", async () => {
    const { call, owner } = await withOwner();
    const res = await call("POST", "/api/admin/users", {
      cookie: owner.cookie,
      body: { username: "editor", displayName: "Editor", role: "editor" },
    });
    expect(res.status).toBe(201);
    const { invite } = (await res.json()) as { invite: { url: string; emailed: boolean } };
    expect(invite.emailed).toBe(false);
    const token = new URL(invite.url).hash.replace("#token=", "");
    const set = await call("POST", "/api/admin/auth/password/set", {
      body: { token, password: NEW_PASSWORD },
    });
    expect(await set.json()).toMatchObject({ status: "signed_in" });
    const cookie = sessionCookieOf(set) as string;
    const me = await call("GET", "/api/admin/auth/me", { cookie });
    expect(await me.json()).toMatchObject({ username: "editor", role: "editor" });
    // An editor may not manage people.
    expect((await call("GET", "/api/admin/users", { cookie })).status).toBe(403);
  });

  it("counts new people and repeated invites together", async () => {
    const { platform, call, owner } = await withOwner();
    const keys: string[] = [];
    const limit = platform.rateLimit.limit;
    platform.rateLimit.limit = (rule, key) => {
      keys.push(key);
      return limit(rule, key);
    };
    const body = { username: "sam", displayName: "Sam", role: "editor" };
    const res = await call("POST", "/api/admin/users", { cookie: owner.cookie, body });
    const { user } = (await res.json()) as { user: { id: string } };
    await call("POST", `/api/admin/users/${user.id}/invite`, { cookie: owner.cookie });
    expect(keys.filter((key) => key.startsWith("invite:"))).toHaveLength(2);
  });

  it("gives access to other people only in a recent sign-in", async () => {
    const { platform, call, owner } = await withOwner();
    platform.clock.advance(60 * 60 * 1000);
    const body = { username: "sam", displayName: "Sam", role: "editor" };
    expect((await call("POST", "/api/admin/users", { cookie: owner.cookie, body })).status).toBe(403);
  });

  it("lists people for the owner", async () => {
    const { call, owner } = await withOwner();
    const res = await call("GET", "/api/admin/users", { cookie: owner.cookie });
    const body = (await res.json()) as { items: { username: string }[] };
    expect(body.items.map((u) => u.username)).toEqual([OWNER.username]);
  });

  it("reads and changes the settings, refusing unknown fields", async () => {
    const { call, owner } = await withOwner();
    const read = await call("GET", "/api/admin/settings", { cookie: owner.cookie });
    expect(read.status).toBe(200);
    const bad = await call("PUT", "/api/admin/settings", { cookie: owner.cookie, body: { nope: true } });
    expect(bad.status).toBe(400);
  });

  it("shows the audit log with the setup and sign-in rows", async () => {
    const { call, owner } = await withOwner();
    const res = await call("GET", "/api/admin/audit", { cookie: owner.cookie });
    const body = (await res.json()) as { items: { action: string }[] };
    expect(body.items.map((r) => r.action)).toContain("auth.login");
  });

  it("keeps every request in this file under the query budget", async () => {
    const { platform, call, owner } = await withOwner();
    for (const path of [
      "/api/admin/auth/me",
      "/api/admin/auth/account",
      "/api/admin/users",
      "/api/admin/audit",
    ]) {
      platform.queries.length = 0;
      await call("GET", path, { cookie: owner.cookie });
      expect(platform.queries.length, path).toBeLessThan(20);
    }
  });
});
