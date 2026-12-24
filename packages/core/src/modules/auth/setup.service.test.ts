import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { recoveryCodes, userRoles, users } from "../../db/schema/index.js";
import { recordingEmail } from "../../ports/email.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { audited, T0 } from "./auth.test.helpers.js";
import { loginWithPassword } from "./password.service.js";
import { completeSetup, createSetupLink, emailSetupLink, hasActiveOwner } from "./setup.service.js";

let env: TestDeps;
beforeEach(async () => {
  env = await createTestDeps();
  env.clock.set(T0);
});
const PASSWORD = "a long good password";
const setup = (token: string, over: Record<string, unknown> = {}) =>
  completeSetup(env.deps, { token, username: "owner", displayName: "Owner", password: PASSWORD, ...over });
const link = async () => {
  const made = await createSetupLink(env.deps);
  if (!made) throw new Error("no setup link");
  return made;
};

describe("owner setup", () => {
  it("prints a 30-minute setup link on the admin origin while no owner exists", async () => {
    const made = await link();
    expect(made.url).toBe(`https://admin.example.test/admin/setup#token=${made.token}`);
    expect(made.expiresAt).toBe("2026-01-01T00:30:00.000Z");
    expect(await hasActiveOwner(env.deps)).toBe(false);
  });

  it("makes the owner with no email, a password and 10 recovery codes stored as hashes", async () => {
    const { userId, recoveryCodes: codes } = await setup((await link()).token);
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    const [user] = await env.deps.db.select().from(users);
    expect(user).toMatchObject({ id: userId, username: "owner", email: null, status: "active" });
    expect(await env.deps.db.select().from(userRoles)).toEqual([{ userId, roleId: "owner" }]);
    const [stored] = await env.deps.db.select().from(recoveryCodes);
    expect(stored?.codeHashes).toHaveLength(10);
    for (const code of codes) expect(JSON.stringify(stored)).not.toContain(code.replace(/-/g, ""));
    expect(await loginWithPassword(env.deps, { login: "owner", password: PASSWORD })).toBe(userId);
    expect(await audited(env.deps, "user.setup_owner")).toHaveLength(1);
  });

  it("works once: the link is gone, and no new link is made once an owner exists", async () => {
    const made = await link();
    await setup(made.token);
    await expect(setup(made.token, { username: "second" })).rejects.toMatchObject({
      code: "unauthenticated",
    });
    expect(await hasActiveOwner(env.deps)).toBe(true);
    expect(await createSetupLink(env.deps)).toBeNull();
    expect(await env.deps.db.select().from(users)).toHaveLength(1);
  });

  it("lets a new link replace the old one, and refuses an expired link", async () => {
    const first = await link();
    const second = await link();
    await expect(setup(first.token)).rejects.toMatchObject({ code: "unauthenticated" });
    env.clock.advance(30 * 60 * 1000);
    await expect(setup(second.token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("makes one owner when two tabs use the same link at once", async () => {
    const made = await link();
    const results = await Promise.allSettled([setup(made.token), setup(made.token, { username: "other" })]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    expect(await env.deps.db.select().from(users)).toHaveLength(1);
  });

  it("keeps the link when the password is the username", async () => {
    const made = await link();
    await expect(setup(made.token, { password: "owner" })).rejects.toMatchObject({ code: "validation" });
    await expect(setup(made.token)).resolves.toMatchObject({ userId: expect.any(String) });
  });
});

describe("the setup link by email", () => {
  const OWNER_EMAIL = "Owner@Example.test";
  const withOwnerEmail = (ownerEmail: string) => ({
    ...env.deps,
    config: { ...env.deps.config, ownerEmail },
  });

  it("goes to the address in the settings, and the new owner keeps that address", async () => {
    const deps = withOwnerEmail(OWNER_EMAIL);
    const email = recordingEmail();
    await emailSetupLink(deps, email);
    expect(email.outbox.map((m) => m.to)).toEqual(["owner@example.test"]);
    const token = /#token=([\w-]+)/.exec(email.outbox[0]?.text ?? "")?.[1] ?? "";
    await completeSetup(deps, { token, username: "owner", displayName: "Owner", password: PASSWORD });
    const [user] = await deps.db.select().from(users);
    expect(user?.email).toBe("owner@example.test");
  });

  it("leaves a fresh link alone for 5 minutes, then sends a new one", async () => {
    const deps = withOwnerEmail(OWNER_EMAIL);
    const email = recordingEmail();
    await emailSetupLink(deps, email);
    await emailSetupLink(deps, email);
    expect(email.outbox).toHaveLength(1);
    env.clock.advance(5 * 60 * 1000 + 1);
    await emailSetupLink(deps, email);
    expect(email.outbox).toHaveLength(2);
  });

  it("still makes the owner when a disabled account holds the address", async () => {
    const deps = withOwnerEmail(OWNER_EMAIL);
    const old = {
      id: "old",
      username: "old",
      displayName: "Old",
      status: "disabled" as const,
      createdAt: T0,
    };
    await deps.db.insert(users).values({ ...old, email: "owner@example.test" });
    const { token } = await link();
    const input = { token, username: "owner", displayName: "Owner", password: PASSWORD };
    const { userId } = await completeSetup(deps, input);
    const [user] = await deps.db.select().from(users).where(eq(users.id, userId));
    expect(user?.email).toBeNull();
  });

  it("is not sent once an owner exists, nor to a missing or bad address", async () => {
    const email = recordingEmail();
    await emailSetupLink(env.deps, email);
    await emailSetupLink(withOwnerEmail("not an address"), email);
    await setup((await link()).token);
    await emailSetupLink(withOwnerEmail(OWNER_EMAIL), email);
    expect(email.outbox).toHaveLength(0);
  });
});
