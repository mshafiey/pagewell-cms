import {
  decideConsent,
  exchangeToken,
  isFreshSession,
  listGrants,
  mcpResourceUrl,
  OAuthError,
  previewConsent,
  registerClient,
  revokeGrant,
} from "@pagewell/core";
import { adminUrlOf } from "@pagewell/core/ports";
import {
  IdParamSchema,
  MCP_SCOPE,
  OAuthAuthorizeRequestSchema,
  OAuthClientRegistrationSchema,
  OAuthConsentInputSchema,
  OAuthTokenRequestSchema,
} from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { ServerEnv } from "../env.js";
import { onError } from "../internal/errors.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

// MCP OAuth in two groups: endpoints for AI apps (no session, RFC error bodies) and the consent page's
// and "My account" calls (session and origin check, like every other admin route).

/** The admin screen that asks the person; the authorization endpoint sends the browser there. */
export const CONSENT_PAGE = "/oauth/authorize";

const fail = (c: Context<ServerEnv>, error: string, description: string) =>
  c.json({ error, error_description: description }, 400);

const origin = (c: Context<ServerEnv>) => c.env.platform.config.adminOrigin;

const protectedResource = (c: Context<ServerEnv>) =>
  c.json({
    resource: mcpResourceUrl(origin(c)),
    // What an AI app may show the person (RFC 9728): the address, so that two sites never look the same.
    resource_name: new URL(c.env.platform.config.siteOrigin ?? origin(c)).host,
    authorization_servers: [origin(c)],
    scopes_supported: [MCP_SCOPE],
    bearer_methods_supported: ["header"],
  });

const MAX_OAUTH_BODY_BYTES = 16 * 1024;
const smallBody = bodyLimit({
  maxSize: MAX_OAUTH_BODY_BYTES,
  onError: (c) => fail(c as Context<ServerEnv>, "invalid_request", "Request body too large"),
});

/** Field names of a refused token request, never a value: enough to see what an AI app sends. */
const sentFields = (form: Record<string, unknown>, issues: { path: PropertyKey[] }[]) => ({
  fields: [...new Set(issues.map((issue) => String(issue.path[0] ?? "body")))].slice(0, 12),
  sent: Object.keys(form)
    .slice(0, 12)
    .map((k) => k.slice(0, 40)),
});

/**
 * For AI apps, open to the internet. Nothing here touches the database before the caller has shown a
 * secret the site issued: registration is stateless (a signed client id) and discovery is static.
 */
export const oauthMachineRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .get("/.well-known/oauth-protected-resource", protectedResource)
  .get("/.well-known/oauth-protected-resource/mcp", protectedResource)
  .get("/.well-known/oauth-authorization-server", (c) =>
    c.json({
      issuer: origin(c),
      authorization_endpoint: `${origin(c)}/oauth/authorize`,
      token_endpoint: `${origin(c)}/oauth/token`,
      registration_endpoint: `${origin(c)}/oauth/register`,
      response_types_supported: ["code"],
      grant_types_supported: ["authorization_code", "refresh_token"],
      code_challenge_methods_supported: ["S256"],
      token_endpoint_auth_methods_supported: ["none"],
      scopes_supported: [MCP_SCOPE],
      authorization_response_iss_parameter_supported: true,
    }),
  )
  // The browser of the person: the consent page in the admin reads the same query.
  .get("/oauth/authorize", (c) => {
    const query = new URL(c.req.url).search;
    return c.redirect(adminUrlOf(c.env.platform.config, CONSENT_PAGE + query), 302);
  })
  .post("/oauth/register", smallBody, async (c) => {
    const input = OAuthClientRegistrationSchema.safeParse(await c.req.json().catch(() => null));
    if (!input.success) {
      const badUri = input.error.issues.some((issue) => issue.path[0] === "redirect_uris");
      return badUri
        ? fail(c, "invalid_redirect_uri", "Up to 3 redirect URIs, https (or http on localhost)")
        : fail(c, "invalid_client_metadata", "Invalid client metadata");
    }
    const { authSecret } = c.env.platform.config;
    const client = await registerClient(authSecret, input.data, c.env.platform.clock.now());
    const body = {
      client_id: client.clientId,
      client_id_issued_at: Math.floor(Date.parse(client.issuedAt) / 1000),
      client_name: client.name,
      redirect_uris: client.redirectUris,
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
    };
    return c.json(body, 201);
  })
  .post("/oauth/token", smallBody, async (c) => {
    const form = await c.req.parseBody();
    const request = OAuthTokenRequestSchema.safeParse(form);
    if (!request.success) {
      c.get("deps").log.warn("oauth.token_refused", sentFields(form, request.error.issues));
      const known = form.grant_type === "authorization_code" || form.grant_type === "refresh_token";
      return known
        ? fail(c, "invalid_request", "Invalid token request")
        : fail(c, "unsupported_grant_type", "Use authorization_code or refresh_token");
    }
    // Tokens are never stored by a cache (RFC 6749 §5.1).
    c.header("pragma", "no-cache");
    return c.json(await exchangeToken(c.get("deps"), request.data));
  })
  .onError((err, c) => (err instanceof OAuthError ? fail(c, err.code, err.message) : onError(err, c)));

/** Under `/api/admin/oauth`: the consent page's calls and the person's connected apps. */
export const oauthAdminRoutes: Hono<ServerEnv> = new Hono<ServerEnv>()
  .use(requireSession)
  .get("/authorize", validate("query", OAuthAuthorizeRequestSchema), async (c) => {
    const preview = await previewConsent(c.get("deps"), c.req.valid("query"));
    return c.json({ ...preview, signInAgain: !isFreshSession(c.get("deps"), c.get("session")) });
  })
  .post("/authorize", validate("json", OAuthConsentInputSchema), async (c) =>
    c.json(await decideConsent(c.get("deps"), c.get("actor"), c.get("session"), c.req.valid("json"))),
  )
  .get("/grants", async (c) => c.json(await listGrants(c.get("deps"), c.get("session").userId)))
  .delete("/grants/:id", validate("param", IdParamSchema), async (c) => {
    await revokeGrant(c.get("deps"), c.get("actor"), c.req.valid("param").id);
    return c.body(null, 204);
  });
