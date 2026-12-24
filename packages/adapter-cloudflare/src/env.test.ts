import { describe, expect, it } from "vitest";
import { type CloudflareEnv, coreConfigOf, turnstileKeysOf } from "./env.js";

const env = (vars: Record<string, string>) => vars as unknown as CloudflareEnv;
const SECRET = "x".repeat(40);

describe("coreConfigOf", () => {
  it("runs in production on an https address and locally on localhost", () => {
    expect(coreConfigOf(env({ PUBLIC_URL: "https://example.com/", PAGEWELL_SECRET: SECRET }))).toEqual({
      env: "production",
      adminOrigin: "https://example.com",
      authSecret: SECRET,
    });
    expect(coreConfigOf(env({ PUBLIC_URL: "http://localhost:8787", PAGEWELL_SECRET: SECRET })).env).toBe(
      "local",
    );
  });

  it("knows the admin's own address", () => {
    const settings = { PUBLIC_URL: "https://example.com", PAGEWELL_SECRET: SECRET };
    expect(coreConfigOf(env({ ...settings, ADMIN_URL: "https://admin.example.com/" }))).toMatchObject({
      adminOrigin: "https://admin.example.com",
      siteOrigin: "https://example.com",
    });
  });

  it("knows a shared sender only from `1`", () => {
    const settings = { PUBLIC_URL: "https://example.com", PAGEWELL_SECRET: SECRET };
    expect(coreConfigOf(env({ ...settings, SHARED_EMAIL: "1" })).sharedEmail).toBe(true);
    expect(coreConfigOf(env({ ...settings, SHARED_EMAIL: "0" }))).not.toHaveProperty("sharedEmail");
  });

  it("passes the owner's address on when it is set", () => {
    const settings = { PUBLIC_URL: "https://example.com", PAGEWELL_SECRET: SECRET };
    expect(coreConfigOf(env({ ...settings, OWNER_EMAIL: " o@x.test " })).ownerEmail).toBe("o@x.test");
    expect(coreConfigOf(env({ ...settings, OWNER_EMAIL: " " }))).not.toHaveProperty("ownerEmail");
  });

  it("names a missing setting without printing any value", () => {
    expect(() => coreConfigOf(env({ PAGEWELL_SECRET: SECRET }))).toThrow(/^PUBLIC_URL is missing/);
    expect(() => coreConfigOf(env({ PUBLIC_URL: "https://example.com" }))).toThrow(
      /PAGEWELL_SECRET is missing/,
    );
  });
});

describe("turnstileKeysOf", () => {
  it("needs both keys or none", () => {
    expect(turnstileKeysOf(env({}))).toBeNull();
    expect(turnstileKeysOf(env({ TURNSTILE_SITE_KEY: "a", TURNSTILE_SECRET_KEY: "b" }))).toEqual({
      siteKey: "a",
      secretKey: "b",
    });
    expect(() => turnstileKeysOf(env({ TURNSTILE_SITE_KEY: "a" }))).toThrow(/both/);
  });
});
