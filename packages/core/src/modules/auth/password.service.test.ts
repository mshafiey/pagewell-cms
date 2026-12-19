import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { oauthClients, oauthGrants, sessions, userPasswords, users } from "../../db/schema/index.js";
import { audited, createAuthTestEnv, T0, USER } from "./auth.test.helpers.js";
import { hashPassword } from "./password.js";
import { changePassword, confirmPassword, loginWithPassword, setPassword } from "./password.service.js";
import { createSession } from "./sessions.service.js";

const PASSWORD = "a long good password";
const actor = { type: "user" as const, userId: USER.id, role: "editor" as const };
const login = (password = PASSWORD, name = USER.username) =>
  loginWithPassword(env.deps, { login: name, password });
const derives = () => vi.spyOn(crypto.subtle, "deriveBits");

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeEach(async () => {
  env = await createAuthTestEnv();
});
afterEach(() => vi.restoreAllMocks());

const addAiGrant = async (clientId: string, grantId: string) => {
  await env.deps.db
    .insert(oauthClients)
    .values({ id: clientId, name: "AI app", redirectUris: [], createdAt: T0 });
  await env.deps.db
    .insert(oauthGrants)
    .values({ id: grantId, clientId, userId: USER.id, scopes: [], createdAt: T0 });
};
const row = async () =>
  (await env.deps.db.select().from(userPasswords).where(eq(userPasswords.userId, USER.id)))[0];
const withPassword = () => setPassword(env.deps, USER, PASSWORD, null);

describe("loginWithPassword", () => {
  it("answers like a wrong password, with one hash, when no password is set yet", async () => {
    const spy = derives();
    await expect(login()).rejects.toMatchObject({
      code: "unauthenticated",
      message: "Wrong username or password",
    });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("refuses the username or the email as password", async () => {
    for (const bad of [` ${USER.username.toUpperCase()} `, USER.email.toUpperCase()]) {
      await expect(setPassword(env.deps, USER, bad, null)).rejects.toMatchObject({ code: "validation" });
    }
  });

  it("accepts the right password by username or email in any case, with one hash", async () => {
    await withPassword();
    const spy = derives();
    expect(await login(PASSWORD, USER.username.toUpperCase())).toBe(USER.id);
    expect(await login(PASSWORD, USER.email.toUpperCase())).toBe(USER.id);
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("answers the same for an unknown name, with one hash at the current setting", async () => {
    const spy = derives();
    await expect(login(PASSWORD, "nobody")).rejects.toMatchObject({ message: "Wrong username or password" });
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it("locks after 5 wrong passwords for 15 minutes, without saying so, then works again", async () => {
    await withPassword();
    for (let i = 0; i < 5; i++)
      await expect(login("wrong password!")).rejects.toMatchObject({ code: "unauthenticated" });
    expect((await row())?.lockedUntil).not.toBeNull();
    const locks = await audited(env.deps, "auth.lockout");
    expect(locks).toHaveLength(1);
    expect(locks[0]).toMatchObject({ targetId: USER.id, meta: { factor: "password" } });
    const spy = derives();
    await expect(login()).rejects.toMatchObject({ message: "Wrong username or password" });
    expect(spy).toHaveBeenCalledTimes(1);
    env.clock.advance(15 * 60 * 1000);
    expect(await login()).toBe(USER.id);
  });

  it("resets the wrong-password counter after a correct sign-in", async () => {
    await withPassword();
    await expect(login("wrong password!")).rejects.toThrow();
    expect((await row())?.failedAttempts).toBe(1);
    await login();
    expect((await row())?.failedAttempts).toBe(0);
  });

  it("hashes again after a correct sign-in with an older setting (two hashes)", async () => {
    await withPassword();
    const old = await hashPassword(env.deps.config.authSecret, PASSWORD, 10_000);
    await env.deps.db.update(userPasswords).set({ hash: old }).where(eq(userPasswords.userId, USER.id));
    const spy = derives();
    expect(await login()).toBe(USER.id);
    expect(spy).toHaveBeenCalledTimes(2);
    expect((await row())?.hash).toMatch(/^pbkdf2-sha256\$p1\$20000\$/);
  });

  it("refuses a disabled user", async () => {
    await withPassword();
    await env.deps.db.update(users).set({ status: "disabled" }).where(eq(users.id, USER.id));
    await expect(login()).rejects.toMatchObject({ code: "unauthenticated" });
  });
});

describe("changePassword", () => {
  it("needs the current password, uses at most two hashes, signs out other sessions and AI apps", async () => {
    await withPassword();
    await addAiGrant("01JC00000000000000000000C2", "01JC00000000000000000000G2");
    await createSession(env.deps, USER.id, { method: "password" });
    await createSession(env.deps, USER.id, { method: "password" });
    const all = await env.deps.db.select().from(sessions).where(eq(sessions.userId, USER.id));
    const currentId = all.at(-1)?.id as string;
    const session = { userId: USER.id, username: USER.username, email: USER.email, sessionId: currentId };
    const input = { currentPassword: "wrong password!", newPassword: "another good password" };
    await expect(changePassword(env.deps, actor, session, input)).rejects.toMatchObject({
      code: "validation",
    });
    expect((await row())?.failedAttempts).toBe(1);

    const spy = derives();
    await changePassword(env.deps, actor, session, { ...input, currentPassword: PASSWORD });
    expect(spy).toHaveBeenCalledTimes(2);
    expect(await login("another good password")).toBe(USER.id);
    const after = await env.deps.db.select().from(sessions).where(eq(sessions.userId, USER.id));
    expect(after.filter((s) => !s.revokedAt).map((s) => s.id)).toEqual([currentId]);
    const [grant] = await env.deps.db.select().from(oauthGrants).where(eq(oauthGrants.userId, USER.id));
    expect(grant?.revokedAt).toBeTruthy();
    expect(await audited(env.deps, "oauth.revoke_all")).toHaveLength(1);
  });

  it("refuses the username as the new password before any hash", async () => {
    const spy = derives();
    const session = { userId: USER.id, username: USER.username, email: null, sessionId: "s" };
    const input = { currentPassword: PASSWORD, newPassword: USER.username };
    await expect(changePassword(env.deps, actor, session, input)).rejects.toMatchObject({
      code: "validation",
    });
    expect(spy).not.toHaveBeenCalled();
  });
});

describe("confirmPassword", () => {
  it("passes a person without a password and checks one who has it", async () => {
    await expect(confirmPassword(env.deps, USER.id)).resolves.toBeUndefined();
    await withPassword();
    await expect(confirmPassword(env.deps, USER.id, "wrong password!")).rejects.toMatchObject({
      code: "validation",
    });
    await expect(confirmPassword(env.deps, USER.id, PASSWORD)).resolves.toBeUndefined();
  });
});
