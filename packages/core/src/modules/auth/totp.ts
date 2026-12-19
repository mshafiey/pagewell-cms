import { safeEqual } from "./crypto.js";

// TOTP (RFC 6238): HMAC-SHA1, 6 digits, 30 s steps, ±1 step window. WebCrypto only.

export const TOTP_STEP_SECONDS = 30;
const WINDOW = 1;

export const stepAt = (nowMs: number) => Math.floor(nowMs / 1000 / TOTP_STEP_SECONDS);

export async function totpCode(secret: Uint8Array<ArrayBuffer>, step: number): Promise<string> {
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(step));
  const key = await crypto.subtle.importKey("raw", secret, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = (mac[19] as number) & 0xf;
  const bin = new DataView(mac.buffer).getUint32(offset) & 0x7fffffff;
  return String(bin % 1_000_000).padStart(6, "0");
}

/**
 * Returns the matched step, or null. A step at or before `lastUsedStep` is refused, so a code
 * works once (no replay inside its window). Every step of the window is computed and compared in
 * constant time, so the timing tells nothing about which step (or digit) matched.
 */
export async function verifyTotp(
  secret: Uint8Array<ArrayBuffer>,
  code: string,
  nowMs: number,
  lastUsedStep: number | null,
): Promise<number | null> {
  if (!/^\d{6}$/.test(code)) return null;
  const now = stepAt(nowMs);
  let matched: number | null = null;
  for (let step = now - WINDOW; step <= now + WINDOW; step++) {
    const same = safeEqual(await totpCode(secret, step), code);
    const unused = lastUsedStep === null || step > lastUsedStep;
    if (same && unused && matched === null) matched = step;
  }
  return matched;
}

export function otpauthUrl(issuer: string, account: string, secretB32: string): string {
  const label = encodeURIComponent(`${issuer}:${account}`);
  const q = `secret=${secretB32}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
  return `otpauth://totp/${label}?${q}`;
}
