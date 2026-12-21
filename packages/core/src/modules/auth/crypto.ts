// Auth crypto on WebCrypto only, so it runs the same on Node and on Workers. One server secret
// (`CoreConfig.authSecret`) is split into one key per purpose with HMAC labels, so a leak of one
// derived value never reveals another.

// Copied into a fresh buffer: `encode()` is typed `Uint8Array<ArrayBufferLike>`, WebCrypto wants ArrayBuffer.
export const utf8 = (text: string) => new Uint8Array(new TextEncoder().encode(text));
export const hex = (buf: ArrayBuffer) =>
  [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export function toBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

/** Throws on anything that is not base64url. */
export function fromBase64Url(text: string): Uint8Array<ArrayBuffer> {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new TypeError("not base64url");
  const binary = atob(text.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

export function randomBytes(length: number): Uint8Array<ArrayBuffer> {
  return crypto.getRandomValues(new Uint8Array(length));
}

/** 32 random bytes, base64url (43 chars). Session tokens and one-time link tokens. */
export const randomToken = () => toBase64Url(randomBytes(32));

export async function sha256Hex(text: string): Promise<string> {
  return hex(await crypto.subtle.digest("SHA-256", utf8(text)));
}

/** SHA-256 as base64url: the PKCE `S256` transform (RFC 7636). */
export async function sha256Base64Url(text: string): Promise<string> {
  return toBase64Url(new Uint8Array(await crypto.subtle.digest("SHA-256", utf8(text))));
}

export async function hmac(
  key: Uint8Array<ArrayBuffer>,
  data: Uint8Array<ArrayBuffer>,
): Promise<ArrayBuffer> {
  const k = await crypto.subtle.importKey("raw", key, { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return crypto.subtle.sign("HMAC", k, data);
}

/** HMAC-SHA256 of `data` with the key for `purpose`, hex. For code hashes, IP hashes and signatures. */
export async function keyedHash(secret: string, purpose: string, data: string): Promise<string> {
  const key = new Uint8Array(await hmac(utf8(secret), utf8(`pagewell:${purpose}`)));
  return hex(await hmac(key, utf8(data)));
}

/** The keyed hash of a client IP for sessions and the audit log (a plain hash of an IPv4 can be reversed). */
export const hashIp = (secret: string, ip: string) => keyedHash(secret, "ip-hash", ip);

/** Compares in time that depends only on the length, so a match cannot be found byte by byte. */
export function safeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

const BASE32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

/** RFC 4648 base32 without padding (TOTP secrets, one-time codes). */
export function base32Encode(bytes: Uint8Array): string {
  let bits = 0;
  let value = 0;
  let out = "";
  for (const byte of bytes) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      out += BASE32[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) out += BASE32[(value << (5 - bits)) & 31];
  return out;
}

/**
 * A one-time code for people to write down: 80 random bits as 16 base32 characters in groups of
 * four (`ABCD-EFGH-IJKL-MNOP`). Recovery codes and TOTP backup codes.
 */
export const newOneTimeCode = () => (base32Encode(randomBytes(10)).match(/.{4}/g) as string[]).join("-");

/** A typed one-time code with case and dashes ignored, ready to hash. */
export const normalizeOneTimeCode = (code: string) => code.toUpperCase().replace(/[^A-Z2-7]/g, "");

/** What a stored secret is for: each purpose has its own key, so one key never opens another's data. */
export type SecretPurpose = "totp" | "webhook";

async function aesKey(secret: string, purpose: SecretPurpose) {
  const raw = new Uint8Array(await hmac(utf8(secret), utf8(`pagewell:${purpose}-enc-v1`)));
  return crypto.subtle.importKey("raw", raw, { name: "AES-GCM" }, false, ["encrypt", "decrypt"]);
}

/** AES-GCM with a key from the server secret, stored as `v1:<iv>:<ciphertext>` (version for key rotation). */
export async function encryptSecret(
  secret: string,
  purpose: SecretPurpose,
  plain: Uint8Array<ArrayBuffer>,
): Promise<string> {
  const iv = randomBytes(12);
  const ct = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await aesKey(secret, purpose), plain);
  return `v1:${toBase64Url(iv)}:${toBase64Url(new Uint8Array(ct))}`;
}

export async function decryptSecret(
  secret: string,
  purpose: SecretPurpose,
  stored: string,
): Promise<Uint8Array<ArrayBuffer>> {
  const [version, iv, ct] = stored.split(":");
  if (version !== "v1" || !iv || !ct) throw new Error("Unknown secret format");
  const plain = await crypto.subtle.decrypt(
    { name: "AES-GCM", iv: fromBase64Url(iv) },
    await aesKey(secret, purpose),
    fromBase64Url(ct),
  );
  return new Uint8Array(plain);
}
