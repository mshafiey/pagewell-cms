import { z } from "zod";
import { requiredText } from "./common.js";

// MCP OAuth: authorization code + PKCE (S256), public clients only.

/** The only scope. Whatever a client asks for, a token never carries more than this. */
export const MCP_SCOPE = "ai_assistant";

// No user info (`https://good.example@evil.example` shows one host and opens another) and no fragment.
const PLAIN_URL = /^https?:\/\/[^/?#@\\]+(?:[/?][^#]*)?$/i;
const LOOPBACK_HOST = /^(localhost|127\.0\.0\.1|\[::1\])$/;
// Printable ASCII only (other hosts and paths come as punycode / percent-encoding): this also bounds
// the size of the client id, which carries these URIs.
const ASCII = /^[!-~]+$/;
const redirectUrl = (options: { protocol: RegExp; hostname?: RegExp }) =>
  z.url(options).max(300).regex(PLAIN_URL, "Invalid redirect URI").regex(ASCII, "Invalid redirect URI");

/** `https` anywhere; `http` only on loopback (desktop clients). */
export const RedirectUriSchema = z.union([
  redirectUrl({ protocol: /^https$/ }),
  redirectUrl({ protocol: /^http$/, hostname: LOOPBACK_HOST }),
]);

// 32 random bytes, base64url: our codes and refresh tokens, and a S256 challenge.
const Token43Schema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invalid value");

/**
 * Dynamic client registration (RFC 7591). Other metadata is ignored: every client is a public client.
 * The limits keep the client id short: it carries this registration, signed.
 */
export const OAuthClientRegistrationSchema = z.object({
  client_name: requiredText(80).optional(),
  redirect_uris: z.array(RedirectUriSchema).min(1).max(3),
});

/** A client id we issued: `<registration>.<signature>`. Only the server, which holds the key, can tell if it is real. */
export const OAuthClientIdSchema = z
  .string()
  .max(2000)
  .regex(/^[A-Za-z0-9_-]+\.[0-9a-f]{64}$/, "Invalid client id");
export type OAuthClientRegistration = z.infer<typeof OAuthClientRegistrationSchema>;

/** The authorization request, as the client put it in the query string of the consent page. */
export const OAuthAuthorizeRequestSchema = z.object({
  response_type: z.literal("code"),
  client_id: OAuthClientIdSchema,
  redirect_uri: z.string().max(300),
  code_challenge: Token43Schema,
  code_challenge_method: z.literal("S256"),
  state: z.string().max(2000).optional(),
  resource: z.string().max(500).optional(),
});
export type OAuthAuthorizeRequest = z.infer<typeof OAuthAuthorizeRequestSchema>;

/** The signed-in person's answer on the consent page. */
export const OAuthConsentInputSchema = OAuthAuthorizeRequestSchema.extend({ approve: z.boolean() });
export type OAuthConsentInput = z.infer<typeof OAuthConsentInputSchema>;

export const OAuthTokenRequestSchema = z.discriminatedUnion("grant_type", [
  z.object({
    grant_type: z.literal("authorization_code"),
    code: Token43Schema,
    client_id: OAuthClientIdSchema,
    redirect_uri: z.string().max(300),
    code_verifier: z.string().regex(/^[A-Za-z0-9._~-]{43,128}$/, "Invalid value"),
    resource: z.string().max(500).optional(),
  }),
  z.object({
    grant_type: z.literal("refresh_token"),
    refresh_token: Token43Schema,
    client_id: OAuthClientIdSchema,
    resource: z.string().max(500).optional(),
  }),
]);
export type OAuthTokenRequest = z.infer<typeof OAuthTokenRequestSchema>;

/** What the consent page shows before the person decides. `signInAgain`: the sign-in is too old to allow. */
export type OAuthConsentPreview = {
  clientName: string;
  redirectHost: string;
  scopes: string[];
  signInAgain: boolean;
};

/** An app the person has connected ("My account"). */
export type OAuthGrantSummary = { id: string; clientName: string; createdAt: string };
