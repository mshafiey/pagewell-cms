import { eq, sql } from "drizzle-orm";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";
import { auditLog, passkeys, sessions, totpSecrets, userPasswords } from "../../db/schema/index.js";
import { createAuthTestEnv, SECRET, USER } from "./auth.test.helpers.js";
import { disableOwnTotp, type FactorSession, removeOwnPasskey } from "./factors.service.js";
import { setPassword } from "./password.service.js";
import { createSession, getSession } from "./sessions.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeAll(async () => {
  env = await createAuthTestEnv();
});

const PASSWORD = "correct horse battery";
const actor = { type: "user" as const, userId: USER.id, role: "editor" as const };

async function signIn(): Promise<FactorSession> {
  const { token } = await createSession(env.deps, USER.id, { method: "password" });
  return { ...(await getSession(env.deps, token)), actor };
}

async function addFactors() {
  const now = env.deps.clock.now();
  await env.deps.db.delete(passkeys);
  await env.deps.db.delete(totpSecrets);
  await env.deps.db.insert(passkeys).values([
    { id: "pk-1", userId: USER.id, publicKey: sql`X'01'`, name: "Phone", createdAt: now },
    { id: "pk-2", userId: USER.id, publicKey: sql`X'01'`, name: "Key", createdAt: now },
  ]);
  await env.deps.db.insert(totpSecrets).values({
    userId: USER.id,
    secretEnc: "v1:x:y",
    backupCodeHashes: ["h"],
    confirmedAt: now,
    createdAt: now,
  });
}

const audits = (action: string) => env.deps.db.select().from(auditLog).where(eq(auditLog.action, action));

describe("remove own sign-in methods", () => {
  beforeEach(async () => {
    await env.deps.db.delete(userPasswords);
    await setPassword(env.deps, USER, PASSWORD, null);
    await addFactors();
  });

  it("removes one passkey with the password, audited", async () => {
    await removeOwnPasskey(env.deps, await signIn(), { id: "pk-1", password: PASSWORD });
    const left = await env.deps.db.select({ id: passkeys.id }).from(passkeys);
    expect(left).toEqual([{ id: "pk-2" }]);
    expect(await audits("user.passkey_removed")).toHaveLength(1);
  });

  it("ends the person's other sessions, keeps this one", async () => {
    const { token: other } = await createSession(env.deps, USER.id, { method: "password" });
    const session = await signIn();
    await disableOwnTotp(env.deps, session, PASSWORD);
    await expect(getSession(env.deps, other)).rejects.toMatchObject({ code: "unauthenticated" });
    expect(
      (await env.deps.db.select().from(sessions).where(eq(sessions.id, session.sessionId)))[0]?.revokedAt,
    ).toBeNull();
  });

  it("turns TOTP off with the password, audited", async () => {
    const before = (await audits("user.totp_disabled")).length;
    await disableOwnTotp(env.deps, await signIn(), PASSWORD);
    expect(await env.deps.db.select().from(totpSecrets)).toHaveLength(0);
    expect(await audits("user.totp_disabled")).toHaveLength(before + 1);
  });

  it("refuses a wrong or missing password and counts it toward the lockout", async () => {
    const session = await signIn();
    await expect(disableOwnTotp(env.deps, session, "wrong one")).rejects.toMatchObject({
      code: "validation",
    });
    await expect(removeOwnPasskey(env.deps, session, { id: "pk-1" })).rejects.toMatchObject({
      code: "validation",
    });
    const [row] = await env.deps.db.select().from(userPasswords);
    expect(row?.failedAttempts).toBe(2);
    expect(await env.deps.db.select().from(passkeys)).toHaveLength(2);
    expect(await env.deps.db.select().from(totpSecrets)).toHaveLength(1);
  });

  it("refuses a session older than 15 minutes", async () => {
    const session = await signIn();
    env.clock.advance(16 * 60 * 1000);
    await expect(disableOwnTotp(env.deps, session, PASSWORD)).rejects.toMatchObject({
      code: "forbidden",
    });
    expect(await env.deps.db.select().from(totpSecrets)).toHaveLength(1);
  });

  it("cannot remove someone else's passkey", async () => {
    await expect(
      removeOwnPasskey(env.deps, { ...(await signIn()), userId: "someone-else" }, { id: "pk-1" }),
    ).rejects.toMatchObject({ code: "not_found" });
    expect(await env.deps.db.select().from(passkeys)).toHaveLength(2);
  });

  it("people without a password (links only) need only the fresh session", async () => {
    await env.deps.db.delete(userPasswords);
    await disableOwnTotp(env.deps, await signIn());
    await expect(disableOwnTotp(env.deps, await signIn())).rejects.toMatchObject({
      code: "not_found",
    });
  });
});
