import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import { passkeys } from "../../db/schema/index.js";
import { accountOverview } from "./account.service.js";
import { createAuthTestEnv, freshSession, PERSON, USER } from "./auth.test.helpers.js";
import { createSession, getSession, revokeSession } from "./sessions.service.js";
import { enrollTotp } from "./totp.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeAll(async () => {
  env = await createAuthTestEnv();
});

async function open(userAgent: string) {
  const { token } = await createSession(env.deps, USER.id, { method: "password", userAgent });
  return getSession(env.deps, token);
}

describe("accountOverview", () => {
  it("lists live sessions (marks the current one) and passkeys, without secrets", async () => {
    const a = await open("A");
    const b = await open("B");
    await env.deps.db.insert(passkeys).values({
      id: "cred1",
      userId: USER.id,
      publicKey: sql`X'01'`,
      name: "Laptop",
      createdAt: env.deps.clock.now(),
    });
    const first = await accountOverview(env.deps, USER.id, a.sessionId);
    expect(first.sessions.filter((s) => s.current)).toHaveLength(1);
    expect(first.sessions.find((s) => s.current)?.id).toBe(a.sessionId);
    expect(first.passkeys).toEqual([expect.objectContaining({ id: "cred1", name: "Laptop" })]);
    expect(JSON.stringify(first)).not.toContain("publicKey");
    await revokeSession(env.deps, b.sessionId);
    expect((await accountOverview(env.deps, USER.id, a.sessionId)).sessions.map((s) => s.id)).toEqual([
      a.sessionId,
    ]);
  });

  it("totpEnabled only after confirmation", async () => {
    await enrollTotp(env.deps, PERSON, freshSession(env.deps));
    expect((await accountOverview(env.deps, USER.id, "x")).totpEnabled).toBe(false);
  });
});
