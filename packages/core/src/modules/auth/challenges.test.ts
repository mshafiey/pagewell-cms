import { beforeAll, describe, expect, it } from "vitest";
import { createAuthTestEnv, T0, USER } from "./auth.test.helpers.js";
import { CHALLENGE_TTL_MS, consumeChallenge, saveChallenge } from "./challenges.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeAll(async () => {
  env = await createAuthTestEnv();
});

const refused = { code: "unauthenticated" };

describe("WebAuthn challenges", () => {
  it("can be used once: a replayed challenge is refused", async () => {
    env.clock.set(T0);
    const id = await saveChallenge(env.deps, "login", USER.id, "abc");
    expect(await consumeChallenge(env.deps, "login", USER.id, id)).toBe("abc");
    await expect(consumeChallenge(env.deps, "login", USER.id, id)).rejects.toMatchObject(refused);
  });

  it("only works for the same purpose and user", async () => {
    env.clock.set(T0);
    const id = await saveChallenge(env.deps, "register", USER.id, "abc");
    await expect(consumeChallenge(env.deps, "login", USER.id, id)).rejects.toMatchObject(refused);
    await expect(
      consumeChallenge(env.deps, "register", "01JC00000000000000000000U2", id),
    ).rejects.toMatchObject(refused);
  });

  it("keeps one challenge per user and purpose: a new one replaces the old", async () => {
    env.clock.set(T0);
    const first = await saveChallenge(env.deps, "login", USER.id, "one");
    const second = await saveChallenge(env.deps, "login", USER.id, "two");
    await expect(consumeChallenge(env.deps, "login", USER.id, first)).rejects.toMatchObject(refused);
    expect(await consumeChallenge(env.deps, "login", USER.id, second)).toBe("two");
  });

  it("expires after 5 minutes", async () => {
    env.clock.set(T0);
    const id = await saveChallenge(env.deps, "login", USER.id, "abc");
    env.clock.advance(CHALLENGE_TTL_MS);
    await expect(consumeChallenge(env.deps, "login", USER.id, id)).rejects.toMatchObject(refused);
  });
});
