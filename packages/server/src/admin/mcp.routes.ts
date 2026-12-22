import { type Deps, OAuthError, verifyAccessToken } from "@pagewell/core";
import {
  type McpReply,
  type McpServer,
  STATELESS_VERSION,
  SUPPORTED_VERSIONS,
  UNSUPPORTED_PROTOCOL_VERSION,
} from "@pagewell/mcp";
import { MCP_SCOPE } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";
import { siteOriginOf } from "../public/context.js";

const VERSION_KEY = "io.modelcontextprotocol/protocolVersion";
/** The `params` field each method's `Mcp-Name` header repeats. */
const NAME_FIELD: Readonly<Record<string, string>> = {
  "tools/call": "name",
  "prompts/get": "name",
  "resources/read": "uri",
};

// The `WWW-Authenticate` header is how an MCP client finds the authorization server (RFC 9728).
function challenge(c: Context<ServerEnv>, refusal?: "invalid_token" | "insufficient_scope") {
  const metadata = `${c.env.platform.config.adminOrigin}/.well-known/oauth-protected-resource`;
  const params = [`resource_metadata="${metadata}"`, `scope="${MCP_SCOPE}"`];
  if (refusal) params.unshift(`error="${refusal}"`);
  c.header("www-authenticate", `Bearer ${params.join(", ")}`);
  return refusal === "insufficient_scope"
    ? c.json({ error: { code: "forbidden", message: "This token may not use the MCP server" } }, 403)
    : c.json({ error: { code: "unauthenticated", message: "A valid access token is required" } }, 401);
}

/** The only lock on `/mcp`: an OAuth access token in the `Authorization` header. Sets the AI `actor`. */
export const mcpToken = createMiddleware<ServerEnv>(async (c, next) => {
  const token = /^Bearer ([^\s]+)$/i.exec(c.req.header("authorization") ?? "")?.[1];
  if (!token) return challenge(c);
  try {
    c.set("actor", await verifyAccessToken(c.get("deps"), token));
  } catch (err) {
    if (!(err instanceof OAuthError)) throw err;
    return challenge(c, err.code === "insufficient_scope" ? "insufficient_scope" : "invalid_token");
  }
  await next();
});

const rpcError = (id: unknown, code: number, message: string): McpReply => ({
  jsonrpc: "2.0",
  id: typeof id === "string" || typeof id === "number" ? id : null,
  error: { code, message },
});

type Body = {
  id?: unknown;
  method?: unknown;
  params?: { _meta?: Record<string, unknown> } & Record<string, unknown>;
};

/**
 * The HTTP rules of the stateless revision: `MCP-Protocol-Version` repeats the version of `_meta`,
 * `Mcp-Method` the method and `Mcp-Name` the tool, prompt or resource, so a gateway can route without
 * reading the body. A header that disagrees with the body is refused, so the two can never be read
 * differently. Returns the refusal, or null.
 */
function headerMismatch(c: Context<ServerEnv>, body: Body): string | null {
  const version = c.req.header("mcp-protocol-version");
  const asked = body.params?._meta?.[VERSION_KEY];
  if (version !== undefined && !SUPPORTED_VERSIONS.includes(version)) return "MCP-Protocol-Version";
  if (asked !== STATELESS_VERSION) return null;
  if (version !== STATELESS_VERSION) return "MCP-Protocol-Version";
  if (c.req.header("mcp-method") !== body.method) return "Mcp-Method";
  const field = typeof body.method === "string" ? NAME_FIELD[body.method] : undefined;
  if (field && c.req.header("mcp-name") !== body.params?.[field]) return "Mcp-Name";
  return null;
}

/**
 * `POST /mcp`: one JSON-RPC message, one reply; `202` with no body for a notification. `hiddenOf` names
 * the tools and guides this request leaves out (those of plugins that are off).
 */
export function mcpRoutes(
  mcp: McpServer,
  siteOrigin: string | undefined,
  hiddenOf: (deps: Deps) => Promise<ReadonlySet<string>> = async () => new Set(),
): Hono<ServerEnv> {
  return new Hono<ServerEnv>()
    .post("/", async (c) => {
      const body = (await c.req.json().catch(() => undefined)) as Body | undefined;
      if (body === undefined) return c.json(rpcError(null, -32700, "Parse error"), 400);
      const wrong = typeof body === "object" && body !== null ? headerMismatch(c, body) : null;
      if (wrong)
        return c.json(rpcError(body.id, -32600, `The ${wrong} header does not match the request`), 400);
      const deps = c.get("deps");
      const hidden = await hiddenOf(deps);
      const reply = await mcp.handle(body, {
        deps,
        actor: c.get("actor"),
        siteOrigin: siteOriginOf(siteOrigin, deps.config),
        hidden,
      });
      if (!reply) return c.body(null, 202);
      return c.json(reply, reply.error?.code === UNSUPPORTED_PROTOCOL_VERSION ? 400 : 200);
    })
    .all("/", (c) => {
      c.header("allow", "POST");
      return c.body(null, 405);
    });
}
