import { MCP_SCOPE, type OAuthTokenRequest, RoleSchema } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { recordAudit } from "../audit/audit.service.js";
import { randomToken, safeEqual, sha256Base64Url, sha256Hex } from "../auth/crypto.js";
import { readAccessToken, signAccessToken } from "./access-token.js";
import { findGrant, restoreRefresh, rotateRefresh } from "./oauth.repo.js";
import { clientRowId } from "./oauth-client.js";
import { isMcpResource } from "./oauth-config.js";
import { OAuthError } from "./oauth-error.js";
import { type CodeRecord, dropSecret, putSecret, type RefreshRecord, readSecret } from "./oauth-store.js";

// Short-lived and revocable (ADR 0012). The refresh token rotates on every use.
export const ACCESS_TOKEN_TTL_S = 60 * 60;
export const REFRESH_TOKEN_TTL_S = 30 * 24 * 60 * 60;

export type TokenResponse = {
  access_token: string;
  token_type: "Bearer";
  expires_in: number;
  refresh_token: string;
  scope: string;
};

/** Why a token request was refused: for our log only, never in the answer. */
export type TokenRefusal =
  | "bad_resource"
  | "no_code"
  | "redirect_mismatch"
  | "pkce_fail"
  | "no_refresh"
  | "client_mismatch"
  | "grant_gone";

/** One log line per refused request, with the reason and nothing the caller sent. */
function logRefusal(deps: Deps, request: OAuthTokenRequest, reason: TokenRefusal) {
  deps.log.warn("oauth.token_refused", { reason, grantType: request.grant_type });
}

// One message for every cause, so a caller cannot probe which part was wrong. The cause is in the log.
function invalidGrant(deps: Deps, request: OAuthTokenRequest, reason: TokenRefusal) {
  logRefusal(deps, request, reason);
  return new OAuthError("invalid_grant", "The code or refresh token is not valid");
}

type GrantState = { role: unknown; grantRevokedAt: unknown; clientRevokedAt: unknown; userStatus: unknown };

/** The grant, only while it, its client and its user are all still good. */
function liveGrant<T extends GrantState>(row: T | undefined) {
  const role = RoleSchema.safeParse(row?.role);
  if (!row || row.grantRevokedAt || row.clientRevokedAt || row.userStatus !== "active" || !role.success) {
    return null;
  }
  return { ...row, role: role.data };
}

type CodeRequest = Extract<OAuthTokenRequest, { grant_type: "authorization_code" }>;

/** A code is dropped before any check: one wrong guess (or a replay) ends it. */
async function redeemCode(deps: Deps, request: CodeRequest) {
  const record = await readSecret<CodeRecord>(deps, "code", request.code);
  if (!record) throw invalidGrant(deps, request, "no_code");
  await dropSecret(deps, "code", request.code);
  if (record.redirectUri !== request.redirect_uri) throw invalidGrant(deps, request, "redirect_mismatch");
  // PKCE (S256): only the client that started the flow knows the verifier behind the challenge.
  const challenge = await sha256Base64Url(request.code_verifier);
  if (!safeEqual(challenge, record.challenge)) throw invalidGrant(deps, request, "pkce_fail");
  return record;
}

async function readRefresh(deps: Deps, request: Extract<OAuthTokenRequest, { grant_type: "refresh_token" }>) {
  const record = await readSecret<RefreshRecord>(deps, "refresh", request.refresh_token);
  if (!record) throw invalidGrant(deps, request, "no_refresh");
  return record;
}

/**
 * Moves the grant to the `next` refresh token (one statement). The used token must be the current
 * one: an older token means it leaked (OAuth 2.0 Security BCP 4.14), so the grant is revoked. Used
 * refresh tokens stay in `Kv` until they expire, so a reuse can still name its grant.
 */
async function useRefreshSlot(
  deps: Deps,
  request: OAuthTokenRequest,
  grantId: string,
  used: string | null,
  next: string,
) {
  const row = await rotateRefresh(deps.db, grantId, used, next, deps.clock.now());
  // The statement only touches live grants, so a revoke here is this reuse's.
  if (row && row.refreshHash !== next && row.grantRevokedAt) {
    await recordAudit(deps, null, {
      action: "oauth.token_reuse",
      targetType: "oauth_client",
      targetId: row.clientId,
      meta: { userId: row.userId },
    });
  }
  const grant = row?.refreshHash === next ? liveGrant(row) : null;
  if (!grant) throw invalidGrant(deps, request, "grant_gone");
  return grant;
}

/** The token endpoint: a code (with its PKCE verifier) or a refresh token becomes a new token pair. */
export async function exchangeToken(deps: Deps, request: OAuthTokenRequest): Promise<TokenResponse> {
  if (!isMcpResource(deps.config.adminOrigin, request.resource)) {
    logRefusal(deps, request, "bad_resource");
    throw new OAuthError("invalid_target", "Tokens are issued for this site's MCP endpoint only");
  }
  const record =
    request.grant_type === "authorization_code"
      ? await redeemCode(deps, request)
      : await readRefresh(deps, request);
  if (record.clientId !== (await clientRowId(request.client_id))) {
    throw invalidGrant(deps, request, "client_mismatch");
  }

  const refreshToken = randomToken();
  const used = request.grant_type === "refresh_token" ? await sha256Hex(request.refresh_token) : null;
  const next = await sha256Hex(refreshToken);
  const grant = await useRefreshSlot(deps, request, record.grantId, used, next);
  try {
    await putSecret(
      deps,
      "refresh",
      refreshToken,
      { grantId: grant.grantId, clientId: grant.clientId },
      REFRESH_TOKEN_TTL_S,
    );
  } catch (error) {
    // A failed `Kv` write (a daily quota) must not leave the client with no token at all. The `Kv` error
    // is the one to report, even if the restore fails too.
    await restoreRefresh(deps.db, grant.grantId, used, next).catch((e: unknown) =>
      deps.log.error("oauth.refresh_restore_failed", { error: String(e) }),
    );
    throw error;
  }
  const expiresAt = new Date(Date.parse(deps.clock.now()) + ACCESS_TOKEN_TTL_S * 1000).toISOString();
  return {
    access_token: await signAccessToken(deps.config.authSecret, { grantId: grant.grantId, expiresAt }),
    token_type: "Bearer",
    expires_in: ACCESS_TOKEN_TTL_S,
    refresh_token: refreshToken,
    scope: grant.scopes.join(" "),
  };
}

/**
 * The AI actor behind a bearer token on `/mcp`. User, client and role come from the database on every request,
 * never from the token, so revoking the grant, the client or the user takes effect at once.
 */
export async function verifyAccessToken(deps: Deps, token: string): Promise<Actor> {
  const claims = await readAccessToken(deps.config.authSecret, token, deps.clock.now());
  const grant = claims && liveGrant(await findGrant(deps.db, claims.grantId));
  if (!grant) throw new OAuthError("invalid_token", "The access token is not valid");
  if (!grant.scopes.includes(MCP_SCOPE)) {
    throw new OAuthError("insufficient_scope", `This needs the ${MCP_SCOPE} scope`);
  }
  return {
    type: "ai",
    userId: grant.userId,
    role: grant.role,
    clientId: grant.clientId,
    grantId: grant.grantId,
  };
}

/** The AI actor of a grant that is still live (user, client and grant), else null: for a link the AI asked for. */
export async function aiActorOfGrant(deps: Deps, grantId: string): Promise<Actor | null> {
  const grant = liveGrant(await findGrant(deps.db, grantId));
  return grant && { type: "ai", userId: grant.userId, role: grant.role, clientId: grant.clientId, grantId };
}
