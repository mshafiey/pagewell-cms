import { describe, expect, it } from "vitest";
import {
  ADMIN_ORIGIN,
  clientFor,
  createTestPlatform,
  OWNER,
  sessionCookieOf,
  setUpOwner,
  totpCodeAt,
} from "../server.test-utils.js";
import { createAdminApp } from "./app.js";

const app = createAdminApp();
const NEW_PASSWORD = "another long password for tests";

async function withOwner(config?: Parameters<typeof createTestPlatform>[0]) {
  const platform = await createTestPlatform(config);
  const call = clientFor(app, platform);
  const owner = await setUpOwner(call, platform);
  return { platform, call, owner };
}

const login = (password = OWNER.password, captchaToken = "pass") => ({
  body: { login: OWNER.username, password, captchaToken },
});

describe("admin API: first owner", () => {
  it("makes the owner from the setup link, signs them in and shows 10 recovery codes once", async () => {
    const { call, owner } = await withOwner();
    expect(owner.recoveryCodes).toHaveLength(10);
    const me = await call("GET", "/api/admin/auth/me", { cookie: owner.cookie });
    expect(await me.json()).toMatchObject({ username: OWNER.username, role: "owner", email: null });
  });

  it("sets the session cookie HttpOnly, Secure, SameSite=Strict with the __Host- name", async () => {
    const platform = await createTestPlatform();
    const call = clientFor(app, platform);
    const { createSetupLink, createDeps } = await import("@pagewell/core");
    const link = await createSetupLink(createDeps(platform, "t"));
    const res = await call("POST", "/api/admin/auth/setup", { body: { token: link?.token, ...OWNER } });
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^__Host-pw_session=/);
    expect(cookie).toContain("HttpOnly");
    expect(cookie).toContain("Secure");
    expect(cookie).toContain("SameSite=Strict");
    expect(cookie).toContain("Path=/");
    expect(cookie).not.toContain("Domain");
  });

  it("uses a plain cookie name without Secure on a local http admin", async () => {
    const platform = await createTestPlatform({ config: { adminOrigin: "http://localhost:3000" } });
    const { createSetupLink, createDeps } = await import("@pagewell/core");
    const link = await createSetupLink(createDeps(platform, "t"));
    const res = await app.request(
      "http://localhost:3000/api/admin/auth/setup",
      {
        method: "POST",
        headers: { "content-type": "application/json", origin: "http://localhost:3000" },
        body: JSON.stringify({ token: link?.token, ...OWNER }),
      },
      { platform, clientIp: "127.0.0.1" },
    );
    const cookie = res.headers.get("set-cookie") ?? "";
    expect(cookie).toMatch(/^pw_session=/);
    expect(cookie).not.toContain("Secure");
  });

  it("refuses the setup link a second time", async () => {
    const platform = await createTestPlatform();
    const call = clientFor(app, platform);
    const { createSetupLink, createDeps } = await import("@pagewell/core");
    const link = await createSetupLink(createDeps(platform, "t"));
    const body = { token: link?.token, ...OWNER };
    expect((await call("POST", "/api/admin/auth/setup", { body })).status).toBe(201);
    expect((await call("POST", "/api/admin/auth/setup", { body })).status).toBe(401);
  });
});

describe("admin API: password sign-in", () => {
  it("signs in with username and password and rotates the session", async () => {
    const { call, owner } = await withOwner();
    const res = await call("POST", "/api/admin/auth/login", { ...login(), cookie: owner.cookie });
    expect(await res.json()).toMatchObject({ status: "signed_in", notice: null });
    const fresh = sessionCookieOf(res);
    expect(fresh).toBeDefined();
    expect(fresh).not.toBe(owner.cookie);
    expect((await call("GET", "/api/admin/auth/me", { cookie: owner.cookie })).status).toBe(401);
    expect((await call("GET", "/api/admin/auth/me", { cookie: fresh })).status).toBe(200);
  });

  it("answers a wrong password and an unknown name the same way", async () => {
    const { call } = await withOwner();
    const wrong = await call("POST", "/api/admin/auth/login", login("not the password"));
    const unknown = await call("POST", "/api/admin/auth/login", {
      body: { login: "nobody", password: "x", captchaToken: "pass" },
    });
    expect(wrong.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it("refuses a failed captcha before checking the password", async () => {
    const { platform, call } = await withOwner();
    platform.queries.length = 0;
    const res = await call("POST", "/api/admin/auth/login", login(OWNER.password, "bot"));
    expect(res.status).toBe(400);
    expect(platform.captcha.calls.at(-1)).toMatchObject({ hostname: new URL(ADMIN_ORIGIN).hostname });
    expect(platform.queries).toHaveLength(0);
  });

  it("limits tries per login name across addresses", async () => {
    const { call } = await withOwner({ limits: { account: { limit: 1, periodSeconds: 60 } } });
    await call("POST", "/api/admin/auth/login", { ...login("wrong one"), clientIp: "192.0.2.10" });
    const res = await call("POST", "/api/admin/auth/login", { ...login(), clientIp: "192.0.2.11" });
    expect(res.status).toBe(429);
  });
});

describe("admin API: second factor", () => {
  it("asks for the authenticator code after the password and signs in with it", async () => {
    const { platform, call, owner } = await withOwner();
    const enroll = await call("POST", "/api/admin/auth/totp/enroll", { cookie: owner.cookie });
    const { secret } = (await enroll.json()) as { secret: string };
    const code = await totpCodeAt(secret, platform.clock.now());
    const confirm = await call("POST", "/api/admin/auth/totp/confirm", {
      cookie: owner.cookie,
      body: { code },
    });
    expect(confirm.status).toBe(204);
    platform.clock.advance(60_000);

    const first = await call("POST", "/api/admin/auth/login", login());
    const step = (await first.json()) as { status: string; ticket: string; methods: string[] };
    expect(step).toMatchObject({ status: "two_factor", methods: ["totp"] });
    expect(sessionCookieOf(first)).toBeUndefined();

    const totp = await call("POST", "/api/admin/auth/totp/login", {
      body: { ticket: step.ticket, code: await totpCodeAt(secret, platform.clock.now()) },
    });
    expect(await totp.json()).toMatchObject({ status: "signed_in" });
    expect(sessionCookieOf(totp)).toBeDefined();
  });

  it("still asks for the second factor after a reset with a recovery code", async () => {
    const { platform, call, owner } = await withOwner();
    const { secret } = (await (
      await call("POST", "/api/admin/auth/totp/enroll", { cookie: owner.cookie })
    ).json()) as {
      secret: string;
    };
    const code = await totpCodeAt(secret, platform.clock.now());
    await call("POST", "/api/admin/auth/totp/confirm", { cookie: owner.cookie, body: { code } });

    const body = {
      login: OWNER.username,
      code: owner.recoveryCodes[0],
      password: NEW_PASSWORD,
      captchaToken: "pass",
    };
    const res = await call("POST", "/api/admin/auth/recovery", { body });
    expect(await res.json()).toMatchObject({ status: "two_factor", codesLeft: 9 });
    expect(sessionCookieOf(res)).toBeUndefined();
    // Every reset ends all sessions.
    expect((await call("GET", "/api/admin/auth/me", { cookie: owner.cookie })).status).toBe(401);
  });
});

describe("admin API: recovery and links", () => {
  it("resets the password with a recovery code, signs in and shows the notice", async () => {
    const { platform, call, owner } = await withOwner();
    platform.clock.advance(1000);
    const body = {
      login: OWNER.username,
      code: owner.recoveryCodes[1],
      password: NEW_PASSWORD,
      captchaToken: "pass",
    };
    const res = await call("POST", "/api/admin/auth/recovery", { body });
    expect(await res.json()).toMatchObject({
      status: "signed_in",
      codesLeft: 9,
      notice: { kind: "password_reset", method: "recovery_code" },
    });
    const again = await call("POST", "/api/admin/auth/recovery", { body });
    expect(again.status).toBe(401);
  });

  it("emails a sign-in link after the answer, and the link signs in once", async () => {
    const platform = await createTestPlatform();
    const call = clientFor(app, platform);
    await setUpOwner(call, platform, { email: "owner@example.test" });

    const res = await call("POST", "/api/admin/auth/link", {
      body: { email: "owner@example.test", captchaToken: "pass" },
    });
    expect(res.status).toBe(202);
    expect(platform.email.outbox).toHaveLength(0);
    await platform.background.settle();
    const mail = platform.email.outbox.at(-1);
    const token = /#token=([\w-]+)/.exec(mail?.text ?? "")?.[1];
    expect(token).toBeDefined();

    const verify = await call("POST", "/api/admin/auth/link/verify", { body: { token } });
    expect(await verify.json()).toMatchObject({ status: "signed_in" });
    expect((await call("POST", "/api/admin/auth/link/verify", { body: { token } })).status).toBe(401);
  });

  it("answers a link request for an unknown email the same way and sends nothing", async () => {
    const { platform, call } = await withOwner();
    const res = await call("POST", "/api/admin/auth/link", {
      body: { email: "nobody@example.test", captchaToken: "pass" },
    });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ sent: true });
    await platform.background.settle();
    expect(platform.email.outbox).toHaveLength(0);
  });

  it("emails the setup link to the address in the settings after the answer, and never says so", async () => {
    const platform = await createTestPlatform({ config: { ownerEmail: "owner@example.test" } });
    const call = clientFor(app, platform);
    const body = { captchaToken: "pass", email: "stranger@example.test" };
    const res = await call("POST", "/api/admin/auth/setup/link", { body });
    expect(res.status).toBe(202);
    expect(await res.json()).toEqual({ sent: true });
    await platform.background.settle();
    expect(platform.email.outbox.map((m) => m.to)).toEqual(["owner@example.test"]);
    await setUpOwner(call, platform);
    expect(await (await call("POST", "/api/admin/auth/setup/link", { body })).json()).toEqual({ sent: true });
    await platform.background.settle();
    expect(platform.email.outbox).toHaveLength(1);
  });

  it("sends no setup email without a passed bot check", async () => {
    const platform = await createTestPlatform({ config: { ownerEmail: "owner@example.test" } });
    const res = await clientFor(app, platform)("POST", "/api/admin/auth/setup/link", {
      body: { captchaToken: "a refused token" },
    });
    expect(res.status).toBe(400);
    await platform.background.settle();
    expect(platform.email.outbox).toHaveLength(0);
  });
});
