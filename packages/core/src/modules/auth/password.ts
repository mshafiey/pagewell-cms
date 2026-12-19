import { fromBase64Url, hmac, randomBytes, safeEqual, toBase64Url, utf8 } from "./crypto.js";

// Password hash: PBKDF2-SHA-256 over HMAC(pepper key, NFC(password)). The pepper key comes from
// the server secret (never in the database). Stored as one string:
// `pbkdf2-sha256$p1$<iterations>$<salt>$<hash>` (salt and hash base64url).

// As high as the CPU limit of a free Worker request allows with two hashes in one request (a
// password change, or a sign-in that upgrades an older hash): see ADR 0020. The pepper makes up
// for the rest, since a stolen database alone cannot be attacked offline. Each stored hash names
// its own count, and a sign-in with an older count stores a new hash, so the number can grow.
export const PASSWORD_ITERATIONS = 30_000;
const ALGORITHM = "pbkdf2-sha256";
const PEPPER_VERSION = "p1";
// The label must not start with `pagewell:` (that prefix belongs to `keyedHash` / `signBlob`).
const PEPPER_LABEL = "pagewell-password-pepper:v1";
// Values read from the database outside these bounds are a failed login, never a hash with them.
const MIN_ITERATIONS = 10_000;
const MAX_ITERATIONS = 100_000;
const SALT_BYTES = 16;
const HASH_BITS = 256;

type Parsed = { iterations: number; salt: Uint8Array<ArrayBuffer>; hash: string };

async function derive(secret: string, password: string, salt: Uint8Array<ArrayBuffer>, iterations: number) {
  const pepper = new Uint8Array(await hmac(utf8(secret), utf8(PEPPER_LABEL)));
  const input = new Uint8Array(await hmac(pepper, utf8(password.normalize("NFC"))));
  const key = await crypto.subtle.importKey("raw", input, "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt, iterations },
    key,
    HASH_BITS,
  );
  return toBase64Url(new Uint8Array(bits));
}

function parse(stored: string | null | undefined): Parsed | null {
  const [algorithm, pepper, rawIterations, salt, hash, ...rest] = (stored ?? "").split("$");
  if (algorithm !== ALGORITHM || pepper !== PEPPER_VERSION || rest.length > 0 || !salt || !hash) return null;
  if (!/^\d{5,6}$/.test(rawIterations ?? "")) return null;
  const iterations = Number(rawIterations);
  if (iterations < MIN_ITERATIONS || iterations > MAX_ITERATIONS) return null;
  try {
    const saltBytes = fromBase64Url(salt);
    return saltBytes.length === SALT_BYTES ? { iterations, salt: saltBytes, hash } : null;
  } catch {
    return null;
  }
}

/** A new stored hash with a fresh random salt (`iterations` other than the current one: tests only). */
export async function hashPassword(secret: string, password: string, iterations = PASSWORD_ITERATIONS) {
  const salt = randomBytes(SALT_BYTES);
  const hash = await derive(secret, password, salt, iterations);
  return `${ALGORITHM}$${PEPPER_VERSION}$${iterations}$${toBase64Url(salt)}$${hash}`;
}

/**
 * Always runs exactly one hash: a missing or unreadable `stored` costs the same as a wrong
 * password, so timing never tells whether an account exists. `outdated` = correct, but stored
 * with another setting (the caller hashes it again).
 */
export async function verifyPassword(
  secret: string,
  password: string,
  stored: string | null | undefined,
): Promise<{ ok: boolean; outdated: boolean }> {
  const parsed = parse(stored);
  if (!parsed) {
    await derive(secret, password, randomBytes(SALT_BYTES), PASSWORD_ITERATIONS);
    return { ok: false, outdated: false };
  }
  const hash = await derive(secret, password, parsed.salt, parsed.iterations);
  const ok = safeEqual(hash, parsed.hash);
  return { ok, outdated: ok && parsed.iterations !== PASSWORD_ITERATIONS };
}
