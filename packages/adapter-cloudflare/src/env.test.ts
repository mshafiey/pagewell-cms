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
