import { afterEach, describe, expect, it, vi } from "vitest";
import { hashPassword, PASSWORD_ITERATIONS, verifyPassword } from "./password.js";

const SECRET = "test-auth-key-0123456789abcdef0123456789";
const derives = () => vi.spyOn(crypto.subtle, "deriveBits");
afterEach(() => vi.restoreAllMocks());

describe("password hash", () => {
  it("stores algorithm, pepper version and iterations, with a random salt", async () => {
    const a = await hashPassword(SECRET, "correct horse battery");
    const b = await hashPassword(SECRET, "correct horse battery");
    expect(a).toMatch(new RegExp(`^pbkdf2-sha256\\$p1\\$${PASSWORD_ITERATIONS}\\$[\\w-]{22}\\$[\\w-]{43}$`));
    expect(a).not.toBe(b);
  });

  it("verifies the right password only, with exactly one hash", async () => {
    const stored = await hashPassword(SECRET, "correct horse battery");
    const spy = derives();
    expect(await verifyPassword(SECRET, "correct horse battery", stored)).toEqual({
      ok: true,
      outdated: false,
    });
    expect(await verifyPassword(SECRET, "correct horse batterY", stored)).toEqual({
      ok: false,
      outdated: false,
    });
    expect(spy).toHaveBeenCalledTimes(2);
  });

  it("is peppered: another server secret never matches", async () => {
    const stored = await hashPassword(SECRET, "correct horse battery");
    expect((await verifyPassword(`${SECRET}x`, "correct horse battery", stored)).ok).toBe(false);
  });

  it("normalizes to NFC (composed and decomposed forms are the same password)", async () => {
    const stored = await hashPassword(SECRET, "café au lait 2026");
    expect((await verifyPassword(SECRET, "café au lait 2026", stored)).ok).toBe(true);
  });

  it("marks a correct password with an older setting as outdated", async () => {
    const stored = await hashPassword(SECRET, "correct horse battery", 10_000);
    expect(await verifyPassword(SECRET, "correct horse battery", stored)).toEqual({
      ok: true,
      outdated: true,
    });
  });

  it("refuses unknown formats and out-of-range values, still costing one current hash", async () => {
    const good = await hashPassword(SECRET, "correct horse battery");
    const [, , , salt, hash] = good.split("$");
    const bad = [
      null,
      "",
      `pbkdf2-sha256$p2$20000$${salt}$${hash}`,
      `pbkdf2-sha512$p1$20000$${salt}$${hash}`,
      `pbkdf2-sha256$p1$9999$${salt}$${hash}`,
      `pbkdf2-sha256$p1$100001$${salt}$${hash}`,
      `pbkdf2-sha256$p1$2e4$${salt}$${hash}`,
      `pbkdf2-sha256$p1$20000$${salt}$${hash}$extra`,
      `pbkdf2-sha256$p1$20000$c2hvcnQ$${hash}`,
    ];
    const spy = derives();
    for (const stored of bad) {
      expect((await verifyPassword(SECRET, "correct horse battery", stored)).ok).toBe(false);
    }
    expect(spy).toHaveBeenCalledTimes(bad.length);
    for (const call of spy.mock.calls) {
      expect((call[0] as { iterations: number }).iterations).toBe(PASSWORD_ITERATIONS);
    }
  });
});
