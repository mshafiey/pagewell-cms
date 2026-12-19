import { describe, expect, it } from "vitest";
import { base32Encode } from "./crypto.js";
import { otpauthUrl, stepAt, totpCode, verifyTotp } from "./totp.js";

// RFC 6238 appendix B, SHA-1 secret; the 6-digit code is the last 6 digits of the 8-digit vector.
const RFC_SECRET = new Uint8Array(new TextEncoder().encode("12345678901234567890"));
const at = (seconds: number) => seconds * 1000;

describe("totp", () => {
  it("matches the RFC 6238 test vectors", async () => {
    expect(await totpCode(RFC_SECRET, stepAt(at(59)))).toBe("287082");
    expect(await totpCode(RFC_SECRET, stepAt(at(1111111109)))).toBe("081804");
    expect(await totpCode(RFC_SECRET, stepAt(at(2000000000)))).toBe("279037");
  });

  it("encodes base32 like RFC 4648", () => {
    expect(base32Encode(new TextEncoder().encode("foobar"))).toBe("MZXW6YTBOI");
  });

  it("accepts one step before and after now, not two", async () => {
    const now = at(1111111109);
    const step = stepAt(now);
    for (const [offset, ok] of [
      [-2, false],
      [-1, true],
      [0, true],
      [1, true],
      [2, false],
    ] as const) {
      const code = await totpCode(RFC_SECRET, step + offset);
      expect(await verifyTotp(RFC_SECRET, code, now, null)).toBe(ok ? step + offset : null);
    }
  });

  it("refuses a code whose step was already used", async () => {
    const now = at(1111111109);
    const code = await totpCode(RFC_SECRET, stepAt(now));
    expect(await verifyTotp(RFC_SECRET, code, now, stepAt(now))).toBeNull();
    expect(await verifyTotp(RFC_SECRET, code, now, stepAt(now) - 1)).toBe(stepAt(now));
  });

  it("refuses codes that are not 6 digits", async () => {
    expect(await verifyTotp(RFC_SECRET, "28708", at(59), null)).toBeNull();
    expect(await verifyTotp(RFC_SECRET, "２８７０８２", at(59), null)).toBeNull();
  });

  it("builds an otpauth URL with an escaped label", () => {
    expect(otpauthUrl("Pagewell", "writer@example.test", "ABC")).toBe(
      "otpauth://totp/Pagewell%3Awriter%40example.test?secret=ABC&issuer=Pagewell&algorithm=SHA1&digits=6&period=30",
    );
  });
});
