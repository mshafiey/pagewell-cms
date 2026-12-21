import { describe, expect, it } from "vitest";
import {
  base32Encode,
  decryptSecret,
  encryptSecret,
  fromBase64Url,
  hashIp,
  keyedHash,
  newOneTimeCode,
  normalizeOneTimeCode,
  randomToken,
  safeEqual,
  sha256Base64Url,
  sha256Hex,
  toBase64Url,
} from "./crypto.js";

const SECRET = "test-secret-0123456789abcdef0123456789abcdef";

describe("auth crypto", () => {
  it("makes 32-byte base64url tokens that differ", () => {
    const a = randomToken();
    expect(fromBase64Url(a)).toHaveLength(32);
    expect(a).toMatch(/^[A-Za-z0-9_-]{43}$/);
    expect(randomToken()).not.toBe(a);
  });

  it("round-trips base64url and refuses other alphabets", () => {
    const bytes = new Uint8Array([0, 251, 255, 62, 63]);
    expect(toBase64Url(bytes)).toBe("APv_Pj8");
    expect(fromBase64Url("APv_Pj8")).toEqual(bytes);
    expect(() => fromBase64Url("a+b/")).toThrow();
  });

  it("hashes with SHA-256 as hex and as base64url", async () => {
    expect(await sha256Hex("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
    // RFC 7636 appendix B.
    expect(await sha256Base64Url("dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk")).toBe(
      "E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM",
    );
  });

  it("gives a different keyed hash per purpose and per secret", async () => {
    const a = await keyedHash(SECRET, "ip-hash", "203.0.113.7");
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashIp(SECRET, "203.0.113.7")).toBe(a);
    expect(await keyedHash(SECRET, "recovery-code", "203.0.113.7")).not.toBe(a);
    expect(await keyedHash(`${SECRET}x`, "ip-hash", "203.0.113.7")).not.toBe(a);
  });

  it("compares strings safely", () => {
    expect(safeEqual("abc", "abc")).toBe(true);
    expect(safeEqual("abc", "abd")).toBe(false);
    expect(safeEqual("abc", "abcd")).toBe(false);
  });

  it("encodes base32 as in RFC 4648", () => {
    expect(base32Encode(new TextEncoder().encode("foobar"))).toBe("MZXW6YTBOI");
  });

  it("makes one-time codes in four groups and reads them back without case or dashes", () => {
    const code = newOneTimeCode();
    expect(code).toMatch(/^[A-Z2-7]{4}(-[A-Z2-7]{4}){3}$/);
    expect(normalizeOneTimeCode(code.toLowerCase())).toBe(code.replace(/-/g, ""));
    expect(newOneTimeCode()).not.toBe(code);
  });

  it("encrypts as v1:<iv>:<ct> and decrypts back", async () => {
    const plain = new Uint8Array([1, 2, 3, 4]);
    const stored = await encryptSecret(SECRET, "totp", plain);
    expect(stored).toMatch(/^v1:[\w-]+:[\w-]+$/);
    expect(await decryptSecret(SECRET, "totp", stored)).toEqual(plain);
  });

  it("still decrypts a TOTP secret stored before keys were named by purpose", async () => {
    // Made by the earlier `encryptSecret(secret, plain)`, whose key was always the TOTP one.
    const stored = "v1:48DkG2cbkyETaVVF:NtLl_yebij-w-01YHXN9XDBrJTvA";
    const plain = await decryptSecret("test-secret-made-before-key-purposes-01", "totp", stored);
    expect(plain).toEqual(new Uint8Array([1, 2, 3, 4, 5]));
  });

  it("refuses a tampered ciphertext, a wrong key and an unknown version", async () => {
    const stored = await encryptSecret(SECRET, "totp", new Uint8Array([9, 9, 9]));
    const [, iv, ct] = stored.split(":") as [string, string, string];
    const flipped = `${ct.slice(0, -2)}${ct.endsWith("AA") ? "BA" : "AA"}`;
    await expect(decryptSecret(SECRET, "totp", `v1:${iv}:${flipped}`)).rejects.toThrow();
    await expect(decryptSecret(`${SECRET}x`, "totp", stored)).rejects.toThrow();
    await expect(decryptSecret(SECRET, "totp", stored.replace("v1:", "v2:"))).rejects.toThrow(
      "Unknown secret format",
    );
  });
});
