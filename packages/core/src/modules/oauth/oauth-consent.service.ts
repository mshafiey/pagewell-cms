import {
  MCP_SCOPE,
  type OAuthAuthorizeRequest,
  type OAuthConsentInput,
  type OAuthConsentPreview,
  type OAuthGrantSummary,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { recordAudit } from "../audit/audit.service.js";
import { randomToken } from "../auth/crypto.js";
import { type CurrentSession, requireOwnFreshSession } from "../auth/sessions.service.js";
import { listLiveGrants, revokeGrantRows, saveConsent } from "./oauth.repo.js";
import { readClient } from "./oauth-client.js";
import { isMcpResource } from "./oauth-config.js";
import { putSecret } from "./oauth-store.js";

const CODE_TTL_S = 60;

// A bad client or redirect URI is shown to the person and never redirected to (open redirect).
async function requireKnownClient(deps: Pick<Deps, "config">, request: OAuthAuthorizeRequest) {
  const client = await readClient(deps.config.authSecret, request.client_id);
  if (!client?.redirectUris.includes(request.redirect_uri)) {
    throw new AppError("validation", "This app is not registered for this return address");
  }
  if (!isMcpResource(deps.config.adminOrigin, request.resource)) {
    throw new AppError("validation", "This app asked for access to a different site");
  }
  return client;
}

export async function previewConsent(
  deps: Pick<Deps, "config">,
  request: OAuthAuthorizeRequest,
): Promise<Omit<OAuthConsentPreview, "signInAgain">> {
  const client = await requireKnownClient(deps, request);
  return { clientName: client.name, redirectHost: new URL(request.redirect_uri).host, scopes: [MCP_SCOPE] };
}

/**
 * The person's answer. Approve = a new grant and a one-time code; both answers go back to the
 * client. Approving needs the person themself in a recent sign-in (a stolen cookie must not add
 * its own AI app); saying no does not.
 */
export async function decideConsent(
  deps: Deps,
  actor: Actor,
  session: Pick<CurrentSession, "userId" | "createdAt">,
  input: OAuthConsentInput,
): Promise<{ redirectTo: string }> {
  if (actor.type !== "user") throw new AppError("forbidden", "Only a person can connect an app");
  if (input.approve)
    requireOwnFreshSession(deps, actor, session, "Sign out and sign in again to connect an app");
  const client = await requireKnownClient(deps, input);
  const redirect = new URL(input.redirect_uri);
  if (input.state !== undefined) redirect.searchParams.set("state", input.state);
  // RFC 9207: lets a client that talks to many servers see which one answered.
  redirect.searchParams.set("iss", deps.config.adminOrigin);
  if (!input.approve) {
    redirect.searchParams.set("error", "access_denied");
    return { redirectTo: redirect.toString() };
  }
  const now = deps.clock.now();
  const grantId = deps.ids.newId();
  await saveConsent(
    deps.db,
    { id: client.rowId, name: client.name, redirectUris: client.redirectUris, createdAt: now },
    { id: grantId, clientId: client.rowId, userId: actor.userId, scopes: [MCP_SCOPE], createdAt: now },
  );
  await recordAudit(deps, actor, {
    action: "oauth.grant",
    targetType: "oauth_client",
    targetId: client.rowId,
    meta: { clientName: client.name },
  });
  const code = randomToken();
  const record = {
    grantId,
    clientId: client.rowId,
    redirectUri: input.redirect_uri,
    challenge: input.code_challenge,
  };
  await putSecret(deps, "code", code, record, CODE_TTL_S);
  redirect.searchParams.set("code", code);
  return { redirectTo: redirect.toString() };
}

/** "My account": the apps this person has connected. */
export const listGrants = (deps: Deps, userId: string): Promise<OAuthGrantSummary[]> =>
  listLiveGrants(deps.db, userId);

/** Ends an app's access at once: every token is checked against the grant in the database. */
export async function revokeGrant(deps: Deps, actor: Actor, grantId: string): Promise<void> {
  if (actor.type !== "user") throw new AppError("forbidden", "Only a person can disconnect an app");
  const [clientId] = await revokeGrantRows(deps.db, actor.userId, deps.clock.now(), grantId);
  if (!clientId) throw new AppError("not_found", "Not found");
  await recordAudit(deps, actor, { action: "oauth.revoke", targetType: "oauth_client", targetId: clientId });
}

/** Part of "sign out everywhere": a person who fears a stolen session also cuts off every AI app. */
export async function revokeAllGrants(deps: Deps, actor: Actor): Promise<number> {
  if (actor.type !== "user") throw new AppError("forbidden", "Only a person can disconnect apps");
  const clientIds = await revokeGrantRows(deps.db, actor.userId, deps.clock.now());
  if (clientIds.length > 0) {
    await recordAudit(deps, actor, { action: "oauth.revoke_all", meta: { apps: clientIds.length } });
  }
  return clientIds.length;
}
