import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { recoveryCodes } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";
import { audited, T0 } from "./auth.test.helpers.js";
import { loginWithPassword } from "./password.service.js";
import { recoveryCodesLeft, regenerateRecoveryCodes, resetWithRecoveryCode } from "./recovery.service.js";
import { createSession, getSession } from "./sessions.service.js";
import { completeSetup, createSetupLink } from "./setup.service.js";

let env: TestDeps;
let owner: { userId: string; recoveryCodes: string[] };
beforeEach(async () => {
  env = await createTestDeps();
  env.clock.set(T0);
  const link = await createSetupLink(env.deps);
  owner = await completeSetup(env.deps, {
    token: link?.token ?? "",
    username: "owner",
    displayName: "Owner",
    password: "the first password",
  });
});
const reset = (code: string, password = "a new good password", login = "owner") =>
  resetWithRecoveryCode(env.deps, { login, code, password });
const wrong = { code: "unauthenticated", message: "Wrong username or recovery code" };

describe("resetWithRecoveryCode", () => {
  it("sets a new password with one code, says how many are left, ends sessions and notices once", async () => {
    const live = await createSession(env.deps, owner.userId, { method: "password" });
    env.clock.advance(1000);
    const code = owner.recoveryCodes[3] as string;
    expect(await reset(code.toLowerCase().replace(/-/g, ""))).toEqual({ userId: owner.userId, codesLeft: 9 });
    expect(await loginWithPassword(env.deps, { login: "owner", password: "a new good password" })).toBe(
      owner.userId,
    );
    await expect(getSession(env.deps, live.token)).rejects.toMatchObject({ code: "unauthenticated" });
    expect((await audited(env.deps, "auth.password_reset"))[0]?.meta).toEqual({ method: "recovery_code" });
    env.clock.advance(1000);
    expect((await createSession(env.deps, owner.userId, { method: "password" })).notice?.method).toBe(
      "recovery_code",
    );
    expect(await recoveryCodesLeft(env.deps, owner.userId)).toBe(9);
  });

  it("takes each code once, even when two requests race", async () => {
    const code = owner.recoveryCodes[0] as string;
    const results = await Promise.allSettled([reset(code), reset(code, "another good password")]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    await expect(reset(code)).rejects.toMatchObject(wrong);
    expect(await recoveryCodesLeft(env.deps, owner.userId)).toBe(9);
  });

  it("answers the same for a wrong code, an unknown name and a person without codes", async () => {
    await expect(reset("AAAA-BBBB-CCCC-DDDD")).rejects.toMatchObject(wrong);
    await expect(
      reset(owner.recoveryCodes[0] as string, "a new good password", "nobody"),
    ).rejects.toMatchObject(wrong);
    await env.deps.db.delete(recoveryCodes);
    await expect(reset(owner.recoveryCodes[0] as string)).rejects.toMatchObject(wrong);
  });

  it("keeps the code when the new password is the username", async () => {
    const code = owner.recoveryCodes[1] as string;
    await expect(reset(code, "OWNER")).rejects.toMatchObject({ code: "validation" });
    expect(await recoveryCodesLeft(env.deps, owner.userId)).toBe(10);
  });
});

describe("regenerateRecoveryCodes", () => {
  const actor: () => Actor = () => ({ type: "user", userId: owner.userId, role: "owner" });

  it("makes a new set after a recent sign-in; the old codes stop working", async () => {
    const codes = await regenerateRecoveryCodes(env.deps, actor(), { userId: owner.userId, createdAt: T0 });
    expect(codes).toHaveLength(10);
    await expect(reset(owner.recoveryCodes[0] as string)).rejects.toMatchObject(wrong);
    expect((await reset(codes[0] as string)).codesLeft).toBe(9);
    expect(await audited(env.deps, "user.recovery_codes_made")).toHaveLength(1);
  });

  it("refuses an old sign-in, the AI and someone else's session", async () => {
    const session = { userId: owner.userId, createdAt: T0 };
    env.clock.advance(15 * 60 * 1000);
    await expect(regenerateRecoveryCodes(env.deps, actor(), session)).rejects.toMatchObject({
      code: "forbidden",
    });
    const ai: Actor = { type: "ai", userId: owner.userId, role: "owner", clientId: "c" };
    await expect(regenerateRecoveryCodes(env.deps, ai, session)).rejects.toMatchObject({ code: "forbidden" });
    const other: Actor = { type: "user", userId: "someone", role: "owner" };
    await expect(regenerateRecoveryCodes(env.deps, other, session)).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});
