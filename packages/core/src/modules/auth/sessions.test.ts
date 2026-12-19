import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { sessions, users } from "../../db/schema/index.js";
import { audited, createAuthTestEnv, T0, USER } from "./auth.test.helpers.js";
import { sha256Hex } from "./crypto.js";
import {
  createSession,
  FRESH_SESSION_MS,
  getSession,
  isFreshSession,
  requireFreshSession,
  revokeAllSessions,
  revokeSession,
  SESSION_IDLE_MS,
  SESSION_MAX_MS,
} from "./sessions.service.js";

let env: Awaited<ReturnType<typeof createAuthTestEnv>>;
beforeEach(async () => {
  env = await createAuthTestEnv();
});

const HOUR = 60 * 60 * 1000;
const login = () =>
  createSession(env.deps, USER.id, { method: "password", ip: "203.0.113.7", userAgent: "UA" });
const advance = (ms: number) => env.clock.advance(ms);

describe("sessions", () => {
  it("stores only the token hash and an HMAC of the IP", async () => {
    const { token, expiresAt } = await login();
    expect(expiresAt).toBe(new Date(Date.parse(T0) + SESSION_MAX_MS).toISOString());
    const [row] = await env.deps.db
      .select()
      .from(sessions)
      .where(eq(sessions.tokenHash, await sha256Hex(token)));
    expect(JSON.stringify(row)).not.toContain(token);
    expect(row?.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(row?.ipHash).not.toBe(await sha256Hex("203.0.113.7"));
    expect(await getSession(env.deps, token)).toMatchObject({
      userId: USER.id,
      username: USER.username,
      email: USER.email,
      role: "editor",
    });
  });

  it("refuses an unknown token", async () => {
    await expect(getSession(env.deps, "nope")).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("refuses a revoked session", async () => {
    const { token } = await login();
    const { sessionId } = await getSession(env.deps, token);
    await revokeSession(env.deps, sessionId);
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("writes one audit row per sign-out", async () => {
    const { token } = await login();
    const { sessionId } = await getSession(env.deps, token);
    await revokeSession(env.deps, sessionId);
    await revokeSession(env.deps, sessionId);
    const rows = await audited(env.deps, "auth.logout");
    expect(rows.map((r) => r.targetId)).toEqual([USER.id]);
  });

  it("expires after 12 h idle, but use keeps it alive", async () => {
    const { token } = await login();
    advance(SESSION_IDLE_MS - HOUR);
    await getSession(env.deps, token);
    advance(SESSION_IDLE_MS - HOUR);
    await expect(getSession(env.deps, token)).resolves.toMatchObject({ userId: USER.id });
    advance(SESSION_IDLE_MS);
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("expires after 7 days even when used all the time", async () => {
    const { token } = await login();
    for (let t = 0; t < SESSION_MAX_MS - 11 * HOUR; t += 11 * HOUR) {
      await getSession(env.deps, token);
      advance(11 * HOUR);
    }
    env.clock.set(new Date(Date.parse(T0) + SESSION_MAX_MS).toISOString());
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("is fresh enough to add a sign-in factor for 15 minutes after the sign-in, whatever its use", async () => {
    const { token } = await login();
    advance(FRESH_SESSION_MS - 1000);
    requireFreshSession(env.deps, await getSession(env.deps, token));
    advance(1000);
    const session = await getSession(env.deps, token);
    expect(isFreshSession(env.deps, session)).toBe(false);
    expect(() => requireFreshSession(env.deps, session, "Sign in again")).toThrowError(
      expect.objectContaining({ code: "forbidden", message: "Sign in again" }),
    );
  });

  it("rotates on login: the old token stops working", async () => {
    const first = await login();
    const second = await createSession(env.deps, USER.id, { method: "password" }, first.token);
    await expect(getSession(env.deps, first.token)).rejects.toMatchObject({ code: "unauthenticated" });
    await expect(getSession(env.deps, second.token)).resolves.toMatchObject({ userId: USER.id });
  });

  it("keeps the current session when signing out everywhere else", async () => {
    const a = await login();
    const b = await login();
    const keep = await getSession(env.deps, a.token);
    expect(await revokeAllSessions(env.deps, USER.id, keep.sessionId)).toBe(1);
    await expect(getSession(env.deps, a.token)).resolves.toMatchObject({ userId: USER.id });
    await expect(getSession(env.deps, b.token)).rejects.toMatchObject({ code: "unauthenticated" });
  });

  it("signs out everywhere", async () => {
    const a = await login();
    const b = await login();
    expect(await revokeAllSessions(env.deps, USER.id)).toBe(2);
    for (const { token } of [a, b]) {
      await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
    }
  });

  it("writes sign-ins and sign-out-everywhere to the audit log, without the token or the IP", async () => {
    const before = (await audited(env.deps, "auth.login")).length;
    const { token } = await login();
    const logins = await audited(env.deps, "auth.login");
    expect(logins).toHaveLength(before + 1);
    expect(logins.at(-1)).toMatchObject({ targetId: USER.id, meta: { method: "password" } });
    expect(logins.at(-1)?.ipHash).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(logins)).not.toContain(token);
    expect(JSON.stringify(logins)).not.toContain("203.0.113.7");

    expect(await revokeAllSessions(env.deps, USER.id)).toBe(1);
    expect((await audited(env.deps, "auth.sessions_revoked")).at(-1)).toMatchObject({
      targetId: USER.id,
      meta: { sessions: 1 },
    });
    const count = (await audited(env.deps, "auth.sessions_revoked")).length;
    expect(await revokeAllSessions(env.deps, USER.id)).toBe(0);
    expect(await audited(env.deps, "auth.sessions_revoked")).toHaveLength(count);
  });

  it("refuses the session of a disabled user", async () => {
    const { token } = await login();
    await env.deps.db.update(users).set({ status: "disabled" }).where(eq(users.id, USER.id));
    await expect(getSession(env.deps, token)).rejects.toMatchObject({ code: "unauthenticated" });
  });
});
