import { describe, expect, it } from "vitest";
import { clientFor, createTestPlatform } from "../server.test-utils.js";
import { createAdminApp } from "./app.js";

const app = createAdminApp();

async function setup(options?: Parameters<typeof createTestPlatform>[0]) {
  const platform = await createTestPlatform(options);
  const lines: string[] = [];
  platform.log = (_level, line) => lines.push(line);
  return { platform, lines, call: clientFor(app, platform) };
}

const emptyForm = () => new FormData();
const SECRET = "signed-link-key-123";

describe("admin API: security review fixes", () => {
  it("logs a refused link request by its route, never the link's key", async () => {
    const { call, lines } = await setup({ limits: { open: { limit: 0, periodSeconds: 60 } } });
    expect((await call("GET", `/upload/${SECRET}`, { origin: null })).status).toBe(429);
    expect((await call("GET", `/preview/theme/${SECRET}`, { origin: null })).status).toBe(429);
    expect((await call("GET", `/preview/draft/${SECRET}`, { origin: null })).status).toBe(429);
    expect((await call("GET", `/preview/answer/${SECRET}`, { origin: null })).status).toBe(429);
    const refused = lines.filter((l) => l.includes("request refused"));
    expect(refused.join("\n")).toContain("/upload/:token");
    expect(refused.join("\n")).toContain("/preview/theme/:token");
    expect(refused.join("\n")).toContain("/preview/draft/:token");
    expect(refused.join("\n")).toContain("/preview/answer/:token");
    expect(lines.join("\n")).not.toContain(SECRET);
  });

  it("logs an answer sent from another site by its route, never the link's key", async () => {
    const { call, lines } = await setup();
    const body = new URLSearchParams({ decision: "approve" });
    const res = await call("POST", `/preview/answer/${SECRET}`, { body, origin: "https://evil.example" });
    expect(res.status).toBe(403);
    expect(lines.join("\n")).toContain("/preview/answer/:token");
    expect(lines.join("\n")).not.toContain(SECRET);
  });

  it("refuses an old upload link before it reads the body", async () => {
    const { call } = await setup();
    // An empty form would be "No photo" (400) if the body were read first.
    const res = await call("POST", "/upload/not-a-real-token", { body: emptyForm() });
    expect(res.status).toBe(410);
  });

  it("counts upload links on the open limit, not the admin limit", async () => {
    const { call } = await setup({ limits: { admin: { limit: 0, periodSeconds: 60 } } });
    expect((await call("GET", "/upload/x", { origin: null })).status).toBe(410);
    const limited = await setup({ limits: { open: { limit: 0, periodSeconds: 60 } } });
    expect((await limited.call("GET", "/upload/x", { origin: null })).status).toBe(429);
  });

  it("gives the JSON errors of upload and preview links the API headers", async () => {
    const { call } = await setup({ limits: { open: { limit: 0, periodSeconds: 60 } } });
    for (const path of ["/upload/x", "/preview/theme/x"]) {
      const res = await call("GET", path, { origin: null });
      expect(res.headers.get("content-type")).toContain("application/json");
      expect(res.headers.get("x-content-type-options")).toBe("nosniff");
      expect(res.headers.get("content-security-policy")).toBe("default-src 'none'; frame-ancestors 'none'");
      expect(res.headers.get("strict-transport-security")).toBe("max-age=63072000");
      expect(res.headers.get("cache-control")).toBe("no-store");
    }
  });

  it("keeps an upload page's own headers", async () => {
    const { call } = await setup();
    const res = await call("GET", "/upload/x", { origin: null });
    expect(res.headers.get("content-security-policy")).toContain("form-action 'self'");
    expect(res.headers.get("referrer-policy")).toBe("same-origin");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(res.headers.get("x-robots-tag")).toBe("noindex, nofollow");
  });

  it("sends HSTS without includeSubDomains", async () => {
    const { call } = await setup();
    const api = await call("GET", "/api/admin/health");
    const page = await call("GET", "/upload/x", { origin: null });
    expect(api.headers.get("strict-transport-security")).toBe("max-age=63072000");
    expect(page.headers.get("strict-transport-security")).toBe("max-age=63072000");
  });

  it("refuses sign-in when the adapter passes no caller address, and logs it", async () => {
    const { platform, lines } = await setup();
    const res = await app.request(
      "https://admin.example.test/api/admin/auth/login",
      {
        method: "POST",
        body: JSON.stringify({ login: "owner", password: "x", captchaToken: "pass" }),
        headers: { "content-type": "application/json", origin: "https://admin.example.test" },
      },
      { platform },
    );
    expect(res.status).toBe(500);
    expect(lines.join("\n")).toContain("clientIp");
  });

  it("refuses OAuth token and register requests from a foreign page", async () => {
    const { call } = await setup();
    const evil = { origin: "https://evil.example" };
    const token = await call("POST", "/oauth/token", { ...evil, body: new URLSearchParams({ a: "b" }) });
    const register = await call("POST", "/oauth/register", { ...evil, body: { redirect_uris: [] } });
    expect(token.status).toBe(403);
    expect(register.status).toBe(403);
    // A machine client sends no Origin: it reaches the endpoint (and fails on its input instead).
    const machine = await call("POST", "/oauth/token", { origin: null, body: new URLSearchParams({}) });
    expect(machine.status).not.toBe(403);
  });
});
