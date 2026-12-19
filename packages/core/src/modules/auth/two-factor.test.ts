import { eq, sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { passkeys, sessions, totpSecrets, userPasswords, users } from "../../db/schema/index.js";
import { createAuthTestEnv, SECRET, T0, USER } from "./auth.test.helpers.js";
import { afterFirstFactor, userFromTicket } from "./two-factor.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeAll(async () => {
  env = await createAuthTestEnv();
});

const totp = { userId: USER.id, secretEnc: "v1:x:y", backupCodeHashes: [], createdAt: T0 };

describe("optional 2FA after password or link", () => {
  it("signs in directly without a second factor (an unconfirmed TOTP does not count)", async () => {
    await env.deps.db.insert(totpSecrets).values(totp);
    expect(await afterFirstFactor(env.deps, USER.id)).toEqual({
      status: "signed_in",
      userId: USER.id,
    });
  });

  it("asks for the factors the user turned on and hands out a ticket", async () => {
    await env.deps.db.update(totpSecrets).set({ confirmedAt: T0 }).where(eq(totpSecrets.userId, USER.id));
    await env.deps.db
      .insert(passkeys)
      .values({ id: "cred1", userId: USER.id, publicKey: sql`X'01'`, name: "Key", createdAt: T0 });
    const result = await afterFirstFactor(env.deps, USER.id);
    expect(result).toMatchObject({ status: "two_factor", methods: ["passkey", "totp"] });
    if (result.status !== "two_factor") throw new Error("expected 2FA");
    expect((await userFromTicket(env.deps, result.ticket)).id).toBe(USER.id);
  });

  it("refuses a tampered, foreign-key or expired ticket, and a disabled user", async () => {
    const result = await afterFirstFactor(env.deps, USER.id);
    if (result.status !== "two_factor") throw new Error("expected 2FA");
    const expired = { code: "unauthenticated" };
    await expect(userFromTicket(env.deps, `${result.ticket}0`)).rejects.toMatchObject(expired);
    await expect(
      userFromTicket(
        { ...env.deps, config: { ...env.deps.config, authSecret: `${SECRET}x` } },
        result.ticket,
      ),
    ).rejects.toMatchObject(expired);
    await env.deps.db.update(users).set({ status: "disabled" }).where(eq(users.id, USER.id));
    await expect(userFromTicket(env.deps, result.ticket)).rejects.toMatchObject(expired);
    await env.deps.db.update(users).set({ status: "active" }).where(eq(users.id, USER.id));
    env.clock.advance(5 * 60 * 1000);
    await expect(userFromTicket(env.deps, result.ticket)).rejects.toMatchObject(expired);
  });

  it("ends a ticket when the password is set or a session is revoked after it was issued", async () => {
    const expired = { code: "unauthenticated" };
    const ticket = async () => {
      const result = await afterFirstFactor(env.deps, USER.id);
      if (result.status !== "two_factor") throw new Error("expected 2FA");
      return result.ticket;
    };
    const password = { userId: USER.id, hash: "x", updatedAt: env.deps.clock.now() };
    const session = {
      id: "s1",
      userId: USER.id,
      tokenHash: "h1",
      createdAt: T0,
      lastSeenAt: T0,
      expiresAt: T0,
    };
    await env.deps.db.insert(userPasswords).values(password);
    await env.deps.db.insert(sessions).values({ ...session, revokedAt: env.deps.clock.now() });

    // Changes made before (or in the same instant as) the ticket do not end it.
    const first = await ticket();
    expect((await userFromTicket(env.deps, first)).id).toBe(USER.id);

    env.clock.advance(1000);
    await env.deps.db.update(userPasswords).set({ updatedAt: env.deps.clock.now() });
    await expect(userFromTicket(env.deps, first)).rejects.toMatchObject(expired);

    const second = await ticket();
    env.clock.advance(1000);
    await env.deps.db.update(sessions).set({ revokedAt: env.deps.clock.now() });
    await expect(userFromTicket(env.deps, second)).rejects.toMatchObject(expired);
    expect((await userFromTicket(env.deps, await ticket())).id).toBe(USER.id);
  });
});
