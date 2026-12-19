import { beforeEach, describe, expect, it } from "vitest";
import { createAuthTestEnv, freshSession, PERSON } from "./auth.test.helpers.js";
import { passkeyRegisterOptions, passkeyRegisterVerify, relyingParty } from "./passkeys.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeEach(async () => {
  env = await createAuthTestEnv();
});

describe("adding a passkey", () => {
  it("gives options to the person themself in a recent sign-in", async () => {
    const { options } = await passkeyRegisterOptions(
      env.deps,
      relyingParty(env.deps),
      PERSON,
      freshSession(env.deps),
    );
    expect(options.rp.id).toBe("admin.example.test");
  });

  it("refuses an AI client, someone else's session and an old sign-in", async () => {
    const rp = relyingParty(env.deps);
    const old = { ...freshSession(env.deps), createdAt: "2025-12-31T00:00:00.000Z" };
    const ai = { ...PERSON, type: "ai" as const, clientId: "c" };
    const other = { ...PERSON, userId: "01JC00000000000000000000U9" };
    for (const [actor, session] of [
      [PERSON, old],
      [ai, freshSession(env.deps)],
      [other, freshSession(env.deps)],
    ] as const) {
      await expect(passkeyRegisterOptions(env.deps, rp, actor, session)).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    const input = { challengeId: "x", name: "Key", response: {} as never };
    await expect(passkeyRegisterVerify(env.deps, rp, PERSON, old, input)).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});
