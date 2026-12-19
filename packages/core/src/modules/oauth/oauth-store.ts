import type { Deps } from "../../deps.js";
import { MIN_KV_TTL_SECONDS } from "../../ports/kv.js";
import { sha256Hex } from "../auth/crypto.js";

// One-time secrets in `Kv`: authorization codes and refresh tokens. The key is the SHA-256 of
// the secret, so reading the store never reveals a usable code or token.

export type OAuthSecretKind = "code" | "refresh";
/** `clientId` = the client's row id (`clientRowId`). */
export type CodeRecord = { grantId: string; clientId: string; redirectUri: string; challenge: string };
export type RefreshRecord = { grantId: string; clientId: string };

// The exact expiry is in the record; the store's TTL is only for cleanup.
const keyFor = async (kind: OAuthSecretKind, secret: string) => `oauth:${kind}:${await sha256Hex(secret)}`;

export async function putSecret(
  deps: Deps,
  kind: OAuthSecretKind,
  secret: string,
  record: CodeRecord | RefreshRecord,
  ttlSeconds: number,
): Promise<void> {
  const expiresAt = new Date(Date.parse(deps.clock.now()) + ttlSeconds * 1000).toISOString();
  await deps.kv.put(await keyFor(kind, secret), JSON.stringify({ ...record, expiresAt }), {
    expirationTtl: Math.max(ttlSeconds, MIN_KV_TTL_SECONDS),
  });
}

/**
 * The record behind a secret that has not expired. A code must be dropped (it works once); a used
 * refresh token stays until it expires, so a reuse still names its grant.
 */
export async function readSecret<T extends CodeRecord | RefreshRecord>(
  deps: Deps,
  kind: OAuthSecretKind,
  secret: string,
): Promise<T | null> {
  const stored = await deps.kv.get(await keyFor(kind, secret));
  if (!stored) return null;
  // Written only by `putSecret`, so the shape is ours.
  const record = JSON.parse(stored) as T & { expiresAt: string };
  return record.expiresAt > deps.clock.now() ? record : null;
}

export const dropSecret = async (deps: Deps, kind: OAuthSecretKind, secret: string) =>
  deps.kv.delete(await keyFor(kind, secret));
