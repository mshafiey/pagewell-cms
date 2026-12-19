import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { auditLog, totpSecrets } from "../../db/schema/index.js";
import { createAuthTestEnv, freshSession, PERSON, T0, USER } from "./auth.test.helpers.js";
import { base32Encode } from "./crypto.js";
import { stepAt, totpCode } from "./totp.js";
import { confirmTotp, enrollTotp, verifyTotpLogin } from "./totp.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
let secretB32: string;
let backupCodes: string[];
beforeAll(async () => {
  env = await createAuthTestEnv();
  env.clock.set(T0);
  ({ secret: secretB32, backupCodes } = await enrollTotp(env.deps, PERSON, freshSession(env.deps)));
});

// Decode the shown secret back to bytes, like an authenticator app does.
function decodeB32(text: string): Uint8Array<ArrayBuffer> {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...text].map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0")).join("");
  return new Uint8Array((bits.match(/.{8}/g) ?? []).map((b) => Number.parseInt(b, 2)));
}
const codeNow = () => totpCode(decodeB32(secretB32), stepAt(Date.parse(env.deps.clock.now())));
const fails = (p: Promise<unknown>) => expect(p).rejects.toMatchObject({ code: "unauthenticated" });

describe("totp service", () => {
  it("stores the secret encrypted and only hashes of 10 backup codes", async () => {
    expect(base32Encode(decodeB32(secretB32))).toBe(secretB32);
    expect(backupCodes).toHaveLength(10);
    expect(backupCodes[0]).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    const [row] = await env.deps.db.select().from(totpSecrets).where(eq(totpSecrets.userId, USER.id));
    const stored = JSON.stringify(row);
    expect(stored).not.toContain(secretB32);
    for (const code of backupCodes) expect(stored).not.toContain(code);
    expect(row?.secretEnc).toMatch(/^v1:/);
  });

  it("does not log in before the code is confirmed", async () => {
    await fails(verifyTotpLogin(env.deps, USER.id, await codeNow()));
  });

  it("confirms with a valid code, then refuses a second setup", async () => {
    await expect(confirmTotp(env.deps, PERSON, freshSession(env.deps), "000000")).rejects.toMatchObject({
      code: "unauthenticated",
    });
    await confirmTotp(env.deps, PERSON, freshSession(env.deps), await codeNow());
    const enabled = await env.deps.db.select().from(auditLog).where(eq(auditLog.action, "user.totp_enabled"));
    expect(enabled.map((e) => e.targetId)).toEqual([USER.id]);
    await expect(enrollTotp(env.deps, PERSON, freshSession(env.deps))).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("accepts a code once (no replay), then the next step's code", async () => {
    env.clock.advance(30_000);
    const code = await codeNow();
    await verifyTotpLogin(env.deps, USER.id, code);
    await fails(verifyTotpLogin(env.deps, USER.id, code));
    env.clock.advance(30_000);
    await verifyTotpLogin(env.deps, USER.id, await codeNow());
  });

  it("refuses a code from 2 steps ago (outside the ±1 window)", async () => {
    const old = await codeNow();
    env.clock.advance(90_000);
    await fails(verifyTotpLogin(env.deps, USER.id, old));
  });

  it("accepts each backup code once, any case and without dashes", async () => {
    const code = backupCodes[3] as string;
    await verifyTotpLogin(env.deps, USER.id, code.toLowerCase().replaceAll("-", ""));
    await fails(verifyTotpLogin(env.deps, USER.id, code));
    await fails(verifyTotpLogin(env.deps, USER.id, "AAAA-AAAA-AAAA-AAAA"));
  });

  const wrong = async (times: number) => {
    for (let i = 0; i < times; i++) await fails(verifyTotpLogin(env.deps, USER.id, "000000"));
  };
  const freshStep = () => env.clock.advance(30_000);

  it("resets the wrong-code count after a good code", async () => {
    await env.deps.db.update(totpSecrets).set({ failedAttempts: 0 }).where(eq(totpSecrets.userId, USER.id));
    await wrong(4);
    freshStep();
    await verifyTotpLogin(env.deps, USER.id, await codeNow());
    await wrong(4);
    freshStep();
    await verifyTotpLogin(env.deps, USER.id, await codeNow());
  });

  it("locks login codes for 15 minutes after 5 wrong codes in a row", async () => {
    await wrong(5);
    const locks = await env.deps.db.select().from(auditLog).where(eq(auditLog.action, "auth.lockout"));
    expect(locks.map((l) => l.meta)).toEqual([{ factor: "totp" }]);
    freshStep();
    await expect(verifyTotpLogin(env.deps, USER.id, await codeNow())).rejects.toMatchObject({
      code: "rate_limited",
    });
    await expect(verifyTotpLogin(env.deps, USER.id, backupCodes[5] as string)).rejects.toMatchObject({
      code: "rate_limited",
    });
    env.clock.advance(15 * 60 * 1000);
    await verifyTotpLogin(env.deps, USER.id, await codeNow());
  });
});

describe("totp service guards", () => {
  beforeAll(async () => {
    env = await createAuthTestEnv();
    env.clock.set(T0);
  });

  it("refuses setup for an AI client, for someone else and in an old sign-in", async () => {
    const ai = { ...PERSON, type: "ai" as const, clientId: "c" };
    await expect(enrollTotp(env.deps, ai, freshSession(env.deps))).rejects.toMatchObject({
      code: "forbidden",
    });
    const other = { ...PERSON, userId: "01JC00000000000000000000U9" };
    await expect(enrollTotp(env.deps, other, freshSession(env.deps))).rejects.toMatchObject({
      code: "forbidden",
    });
    const old = { ...freshSession(env.deps), createdAt: "2025-12-31T00:00:00.000Z" };
    await expect(enrollTotp(env.deps, PERSON, old)).rejects.toMatchObject({ code: "forbidden" });
    await expect(confirmTotp(env.deps, PERSON, old, "000000")).rejects.toMatchObject({ code: "forbidden" });
  });

  it("checks at most 5 of many parallel wrong codes, then locks", async () => {
    ({ secret: secretB32 } = await enrollTotp(env.deps, PERSON, freshSession(env.deps)));
    await confirmTotp(env.deps, PERSON, freshSession(env.deps), await codeNow());
    env.clock.advance(30_000);
    const tries = Array.from({ length: 20 }, () => verifyTotpLogin(env.deps, USER.id, "000000"));
    const codes = (await Promise.allSettled(tries)).map((r) =>
      r.status === "rejected" ? r.reason.code : "ok",
    );
    expect(codes.filter((c) => c === "unauthenticated")).toHaveLength(5);
    expect(codes.filter((c) => c === "rate_limited")).toHaveLength(15);
    await expect(verifyTotpLogin(env.deps, USER.id, await codeNow())).rejects.toMatchObject({
      code: "rate_limited",
    });
  });
});
