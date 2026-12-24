import { describe, expect, it } from "vitest";
import { clientFor, createTestPlatform, setUpOwner } from "../server.test-utils.js";
import { createAdminApp, MAX_JSON_BYTES } from "./app.js";

const app = createAdminApp();

async function setup(options?: Parameters<typeof createTestPlatform>[0]) {
  const platform = await createTestPlatform(options);
  return { platform, call: clientFor(app, platform) };
}

describe("admin API: HTTP rules", () => {
  it("answers health with ok and the API headers", async () => {
    const { call } = await setup();
    const res = await call("GET", "/api/admin/health");
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: "ok" });
    expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'");
    expect(res.headers.get("x-frame-options")).toBe("DENY");
    expect(res.headers.get("x-content-type-options")).toBe("nosniff");
    expect(res.headers.get("strict-transport-security")).toContain("max-age=63072000");
    expect(res.headers.get("cache-control")).toBe("no-store");
    expect(res.headers.get("x-request-id")).toMatch(/^[0-9a-f-]{36}$/);
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("answers an unknown path with the JSON 404 and the same headers", async () => {
    const { call } = await setup();
    const res = await call("GET", "/api/admin/nothing-here");
    expect(res.status).toBe(404);
    expect(await res.json()).toEqual({ error: { code: "not_found", message: "Not found" } });
    expect(res.headers.get("content-security-policy")).toContain("default-src 'none'");
  });

  it("refuses a state change from another origin or with no origin", async () => {
    const { call } = await setup();
    const body = { login: "owner", password: "x", captchaToken: "pass" };
    const foreign = await call("POST", "/api/admin/auth/login", { body, origin: "https://evil.example" });
    const missing = await call("POST", "/api/admin/auth/login", { body, origin: null });
    expect(foreign.status).toBe(403);
    expect(missing.status).toBe(403);
    expect(((await foreign.json()) as { error: { code: string } }).error.code).toBe("forbidden");
  });

  it("lets a read through without an origin", async () => {
    const { call } = await setup();
    const res = await call("GET", "/api/admin/auth/login-config", { origin: null });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ captchaSiteKey: null, email: true, setupEmail: false });
  });

  it("refuses a body over the limit before reading it", async () => {
    const { call } = await setup();
    const big = "x".repeat(MAX_JSON_BYTES + 1);
    const res = await call("POST", "/api/admin/auth/login", { body: { login: big } });
    expect(res.status).toBe(413);
  });

  it("answers malformed JSON with a validation error", async () => {
    const { platform } = await setup();
    const res = await app.request(
      "https://admin.example.test/api/admin/auth/login",
      {
        method: "POST",
        body: "{not json",
        headers: { "content-type": "application/json", origin: "https://admin.example.test" },
      },
      { platform, clientIp: "192.0.2.1" },
    );
    expect(res.status).toBe(400);
    expect(((await res.json()) as { error: { code: string } }).error.code).toBe("validation");
  });

  it("counts every API request per address and answers 429 with retry-after past the limit", async () => {
    const { call } = await setup({ limits: { admin: { limit: 2, periodSeconds: 60 } } });
    await call("GET", "/api/admin/health");
    await call("GET", "/api/admin/health");
    const third = await call("GET", "/api/admin/health");
    const other = await call("GET", "/api/admin/health", { clientIp: "192.0.2.99" });
    expect(third.status).toBe(429);
    expect(third.headers.get("retry-after")).toBe("60");
    expect(other.status).toBe(200);
  });

  it("counts sign-in writes on the tighter auth limit but not reads", async () => {
    const { call } = await setup({ limits: { auth: { limit: 1, periodSeconds: 60 } } });
    const body = { login: "nobody", password: "wrong password", captchaToken: "pass" };
    expect((await call("POST", "/api/admin/auth/login", { body })).status).toBe(401);
    expect((await call("POST", "/api/admin/auth/login", { body })).status).toBe(429);
    expect((await call("GET", "/api/admin/auth/login-config")).status).toBe(200);
  });

  it("logs a refused request as a warning without its body", async () => {
    const { platform, call } = await setup();
    const entries: string[] = [];
    platform.log = (_level, line) => entries.push(line);
    await call("GET", "/api/admin/users");
    expect(entries.some((l) => l.includes("request refused") && l.includes("/api/admin/users"))).toBe(true);
  });

  it("refuses a signed-in route without a session", async () => {
    const { call } = await setup();
    for (const path of [
      "/api/admin/auth/me",
      "/api/admin/users",
      "/api/admin/settings",
      "/api/admin/audit",
    ]) {
      expect((await call("GET", path)).status).toBe(401);
    }
  });

  it("refuses a session cookie that does not exist", async () => {
    const { platform, call } = await setup();
    await setUpOwner(call, platform);
    const res = await call("GET", "/api/admin/auth/me", { cookie: "__Host-pw_session=forged" });
    expect(res.status).toBe(401);
  });
});
