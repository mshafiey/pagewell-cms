import { fromBase64Url, keyedHash, safeEqual, toBase64Url, utf8 } from "./crypto.js";

// `<base64url(JSON)>.<HMAC-SHA256>`: data the server can trust later without storing it. Each
// purpose gets its own key from the server secret, so a blob signed for one purpose never passes
// for another.

export async function signBlob(secret: string, purpose: string, claims: object): Promise<string> {
  const payload = toBase64Url(utf8(JSON.stringify(claims)));
  return `${payload}.${await keyedHash(secret, purpose, payload)}`;
}

/** The claims, only when we signed this exact blob for this purpose; null for anything else. */
export async function readBlob<T>(secret: string, purpose: string, blob: string): Promise<T | null> {
  const [payload, signature, ...rest] = blob.split(".");
  if (!payload || !signature || rest.length > 0) return null;
  if (!safeEqual(signature, await keyedHash(secret, purpose, payload))) return null;
  // Signed by us, so the shape is ours; a format change gets a new purpose label.
  return JSON.parse(new TextDecoder().decode(fromBase64Url(payload))) as T;
}
