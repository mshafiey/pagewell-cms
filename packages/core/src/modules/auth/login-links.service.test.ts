import type { Role } from "@pagewell/schemas";
import { eq, sql } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { passkeys, sessions, totpSecrets } from "../../db/schema/index.js";
import { recordingEmail } from "../../ports/email.js";
import { addUser, audited, createAuthTestEnv, freshFor, PERSON, T0, USER } from "./auth.test.helpers.js";
import { linkExternalIdentity } from "./external-login.service.js";
import { createHostResetLink } from "./host-reset.service.js";
import { issueLink } from "./links.js";
import {
  issuePasswordLink,
  requestLoginLink,
  sendAccountNotice,
  setPasswordWithLink,
  signInWithLink,
} from "./login-links.service.js";
import { loginWithPassword, setPassword } from "./password.service.js";
import { createSession, getSession } from "./sessions.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
let email: ReturnType<typeof recordingEmail>;
beforeEach(async () => {
  env = await createAuthTestEnv();
  email = recordingEmail();
});
const lastToken = () => {
  const token = email.outbox.at(-1)?.text.match(/#token=([\w-]+)/)?.[1];
  if (!token) throw new Error("no link emailed");
  return token;
};
const OWNER = { id: "01JC000000000000000000OWN1", username: "owner" };

describe("requestLoginLink", () => {
  it("emails active users only, once a minute per purpose", async () => {
    await requestLoginLink(env.deps, email, "nobody@example.test", "login");
    expect(email.outbox).toHaveLength(0);
    await requestLoginLink(env.deps, email, USER.email.toUpperCase(), "reset");
    expect(email.outbox.at(-1)).toMatchObject({ to: USER.email, subject: "Reset your Pagewell password" });
    const first = lastToken();
    await requestLoginLink(env.deps, email, USER.email, "reset");
    expect(email.outbox).toHaveLength(1);
    env.clock.advance(61 * 1000);
    await requestLoginLink(env.deps, email, USER.email, "reset");
    expect(email.outbox).toHaveLength(2);
    expect(lastToken()).not.toBe(first);
  });
});

describe("issuePasswordLink", () => {
  const admin = { type: "user" as const, userId: "01JC000000000000000000ADM1", role: "admin" as const };
  const owner = { type: "user" as const, userId: OWNER.id, role: "owner" as const };
  type Who = Omit<typeof admin, "role"> & { role: Role };
  const issue = (actor: Who, userId: string) =>
    issuePasswordLink(env.deps, actor, freshFor(env.deps, actor), email, userId);
  const forbidden = { code: "forbidden" };

  it("returns an invite to pass on, audits who made it, and emails it only when the user has an email", async () => {
    await addUser(env.deps, { id: "01JC000000000000000000NOML", username: "nomail" });
    const quiet = await issue(admin, "01JC000000000000000000NOML");
    expect(quiet.emailed).toBe(false);
    expect(quiet.url).toContain("/admin/login/set-password#token=");
    expect(email.outbox).toHaveLength(0);
    const sent = await issue(admin, USER.id);
    expect(sent.emailed).toBe(true);
    expect(lastToken()).toBe(sent.token);
    const rows = await audited(env.deps, "user.invite_link");
    expect(rows.at(-1)).toMatchObject({ actorId: admin.userId, targetId: USER.id });
    expect(JSON.stringify(rows)).not.toContain(sent.token);
  });

  it("refuses a user at or above the actor's role, people without user management, and an old sign-in", async () => {
    await addUser(env.deps, OWNER, "owner");
    await expect(issue(admin, OWNER.id)).rejects.toMatchObject(forbidden);
    await expect(issue({ ...admin, role: "editor" }, USER.id)).rejects.toMatchObject(forbidden);
    const old = freshFor(env.deps, admin);
    env.clock.advance(15 * 60 * 1000);
    await expect(issuePasswordLink(env.deps, admin, old, email, USER.id)).rejects.toMatchObject(forbidden);
  });

  const waysIn: [string, () => Promise<unknown>][] = [
    ["signed in with an email link", () => createSession(env.deps, USER.id, { method: "link" })],
    ["has a password", () => setPassword(env.deps, USER, "the first good password", null)],
    [
      "has a passkey",
      () =>
        env.deps.db
          .insert(passkeys)
          .values({ id: "key-1", userId: USER.id, publicKey: sql`X'01'`, name: "Key", createdAt: T0 }),
    ],
    [
      "has a linked account",
      () => linkExternalIdentity(env.deps, PERSON, { provider: "example", subject: "writer-1" }),
    ],
  ];
  it.each(waysIn)("an admin gets no link for a person who %s, an owner does", async (_way, signIn) => {
    const invite = await issue(admin, USER.id);
    await signIn();
    await expect(issue(admin, USER.id)).rejects.toMatchObject(forbidden);
    // The invite the admin kept from before opens nothing either.
    await expect(
      setPasswordWithLink(env.deps, invite.token, "a password of the admin"),
    ).rejects.toMatchObject({
      code: "unauthenticated",
    });
    const link = await issue(owner, USER.id);
    expect(await setPasswordWithLink(env.deps, link.token, "a long good password")).toBe(USER.id);
    expect(await audited(env.deps, "user.password_link")).toMatchObject([
      { actorId: OWNER.id, targetId: USER.id },
    ]);
  });

  it("an owner's link lasts a day, ends the sessions, keeps the second factor and is named in the notice", async () => {
    const live = await createSession(env.deps, USER.id, { method: "link" });
    const factor = { secretEnc: "v1:a:b", backupCodeHashes: [], confirmedAt: T0, createdAt: T0 };
    await env.deps.db.insert(totpSecrets).values({ userId: USER.id, ...factor });
    env.clock.advance(1000);
    const link = await issue(owner, USER.id);
    expect(link.expiresAt).toBe("2026-01-02T00:00:01.000Z");
    await setPasswordWithLink(env.deps, link.token, "a long good password");
    await expect(getSession(env.deps, live.token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(await env.deps.db.select().from(totpSecrets)).toHaveLength(1);
    env.clock.advance(1000);
    const next = await createSession(env.deps, USER.id, { method: "totp" });
    expect(next.notice?.method).toBe("owner_link");
  });
});

describe("signInWithLink", () => {
  it("takes an email link or an external link and names the method", async () => {
    const login = await issueLink(env.deps, USER.id, "login");
    expect(await signInWithLink(env.deps, login.token)).toMatchObject({ id: USER.id, method: "link" });
    const external = await issueLink(env.deps, USER.id, "external");
    expect(await signInWithLink(env.deps, external.token)).toMatchObject({ id: USER.id, method: "external" });
    const reset = await issueLink(env.deps, USER.id, "reset");
    await expect(signInWithLink(env.deps, reset.token)).rejects.toMatchObject({ code: "unauthenticated" });
  });
});

describe("setPasswordWithLink", () => {
  it("sets the password from an invite link without ending anything", async () => {
    const invite = await issueLink(env.deps, USER.id, "invite");
    expect(await setPasswordWithLink(env.deps, invite.token, "a long good password")).toBe(USER.id);
    expect(await audited(env.deps, "auth.password_reset")).toHaveLength(0);
  });

  it("refuses an invite link for a user who already has a password", async () => {
    await setPassword(env.deps, USER, "the first good password", null);
    const invite = await issueLink(env.deps, USER.id, "invite");
    await expect(setPasswordWithLink(env.deps, invite.token, "a long good password")).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(
      await loginWithPassword(env.deps, { login: USER.username, password: "the first good password" }),
    ).toBe(USER.id);
  });

  it("ends the person's other one-time links on a reset", async () => {
    const login = await issueLink(env.deps, USER.id, "login");
    const reset = await issueLink(env.deps, USER.id, "reset");
    await setPasswordWithLink(env.deps, reset.token, "a long good password");
    await expect(signInWithLink(env.deps, login.token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("resets from an email link once, keeps the link on a bad password, ends every session, notices once", async () => {
    const old = await createSession(env.deps, USER.id, { method: "password" });
    env.clock.advance(1000);
    const reset = await issueLink(env.deps, USER.id, "reset");
    await expect(setPasswordWithLink(env.deps, reset.token, USER.email)).rejects.toMatchObject({
      code: "validation",
    });
    await setPasswordWithLink(env.deps, reset.token, "third good password");
    await expect(setPasswordWithLink(env.deps, reset.token, "fourth good password")).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await expect(getSession(env.deps, old.token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect((await audited(env.deps, "auth.password_reset"))[0]?.meta).toEqual({ method: "email_link" });
    expect(await loginWithPassword(env.deps, { login: USER.username, password: "third good password" })).toBe(
      USER.id,
    );
    env.clock.advance(1000);
    const next = await createSession(env.deps, USER.id, { method: "password" });
    expect(next.notice).toMatchObject({ kind: "password_reset", method: "email_link" });
    env.clock.advance(1000);
    expect((await createSession(env.deps, USER.id, { method: "password" })).notice).toBeNull();
  });
});

describe("hosting reset", () => {
  beforeEach(async () => {
    await addUser(env.deps, OWNER, "owner");
  });

  it("makes a 15-minute link for the only owner that resets the password and removes second factors", async () => {
    await env.deps.db
      .insert(passkeys)
      .values({ id: "key-1", userId: OWNER.id, publicKey: sql`X'01'`, name: "Key", createdAt: T0 });
    await env.deps.db.insert(totpSecrets).values({
      userId: OWNER.id,
      secretEnc: "v1:a:b",
      backupCodeHashes: [],
      confirmedAt: T0,
      createdAt: T0,
    });
    const live = await createSession(env.deps, OWNER.id, { method: "password" });
    env.clock.advance(1000);
    const link = await createHostResetLink(env.deps);
    expect(link.expiresAt).toBe("2026-01-01T00:15:01.000Z");
    expect(await audited(env.deps, "auth.host_reset_link")).toHaveLength(1);
    await setPasswordWithLink(env.deps, link.token, "a brand new password");
    await expect(getSession(env.deps, live.token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(await env.deps.db.select().from(passkeys)).toHaveLength(0);
    expect(await env.deps.db.select().from(totpSecrets)).toHaveLength(0);
    expect((await audited(env.deps, "auth.password_reset"))[0]?.meta).toEqual({
      method: "hosting",
      removedTwoFactor: true,
    });
    expect((await createSession(env.deps, OWNER.id, { method: "password" })).notice?.method).toBe("hosting");
  });

  it("names the owner when there are several, and never resets a non-owner", async () => {
    await addUser(env.deps, { id: "01JC000000000000000000OWN2", username: "second" }, "owner");
    await expect(createHostResetLink(env.deps)).rejects.toMatchObject({ code: "validation" });
    expect((await createHostResetLink(env.deps, { username: "Second" })).token).toMatch(/^[\w-]{43}$/);
    await expect(createHostResetLink(env.deps, { username: USER.username })).rejects.toMatchObject({
      code: "not_found",
    });
  });

  it("expires after 15 minutes", async () => {
    const link = await createHostResetLink(env.deps);
    env.clock.advance(15 * 60 * 1000);
    await expect(setPasswordWithLink(env.deps, link.token, "a brand new password")).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(await env.deps.db.select().from(sessions).where(eq(sessions.userId, OWNER.id))).toHaveLength(0);
  });
});

describe("sendAccountNotice", () => {
  it("emails a notice that links to My account", async () => {
    expect(await sendAccountNotice(env.deps, email, USER.email, "password-changed")).toBe(true);
    expect(email.outbox[0]?.text).toContain("https://admin.example.test/admin/account");
  });
});
