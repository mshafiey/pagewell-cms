import { type Actor, AppError, type Deps, PAGES_GUIDE } from "@pagewell/core";
import { buildGuides, type Guide } from "@pagewell/knowledge";
import { toJsonSchema } from "@pagewell/schemas";
import { callTool } from "./call-tool.js";
import { getPrompt, instructionsFor, listPrompts, listResources, readResource } from "./guidance.js";
import type { McpCall, McpTool } from "./tool.js";
import { CORE_TOOLS } from "./tools/index.js";
import {
  handshakeVersion,
  requestVersion,
  STATELESS_VERSION,
  SUPPORTED_VERSIONS,
  UNSUPPORTED_PROTOCOL_VERSION,
} from "./versions.js";

/** A fixed resource an extra tool needs, such as the page of an MCP Apps view. */
export type StaticResource = {
  uri: string;
  name: string;
  mimeType: string;
  text: string;
  description?: string;
  _meta?: Record<string, unknown>;
};

export type McpOptions = {
  /** Tools beyond core: tools the server builds (they need a renderer) and plugin tools. Names are unique. */
  tools?: readonly McpTool[];
  /** Guides beyond core and the page-block guide, such as plugin guides and packs. */
  guides?: readonly Guide[];
  resources?: readonly StaticResource[];
  /** Reported as `serverInfo.version`. */
  serverVersion?: string;
};

/** What one HTTP request brings: the platform's services, the AI actor of the token and the addresses. */
export type McpRequest = {
  deps: Deps;
  actor: Actor;
  /** Base address of the admin app for links; default `deps.config.adminOrigin`. */
  adminUrl?: string;
  /** The public site's address, or null when it is not known. */
  siteOrigin: string | null;
};

type Id = string | number | null;
type Message = { jsonrpc: "2.0"; id?: Id; method: string; params?: Record<string, unknown> };
export type McpReply = {
  jsonrpc: "2.0";
  id: Id;
  result?: unknown;
  error?: { code: number; message: string; data?: unknown };
};

export type McpServer = {
  readonly tools: readonly McpTool[];
  /** One JSON-RPC message in, one reply out; `null` for a notification (HTTP 202, no body). */
  handle(message: unknown, request: McpRequest): Promise<McpReply | null>;
};

const rpcError = (id: Id, code: number, message: string, data?: unknown): McpReply => ({
  jsonrpc: "2.0",
  id,
  error: data === undefined ? { code, message } : { code, message, data },
});
const ok = (id: Id, result: unknown): McpReply => ({ jsonrpc: "2.0", id, result });

function isMessage(v: unknown): v is Message {
  if (typeof v !== "object" || v === null) return false;
  const m = v as Partial<Message>;
  const params = m.params as unknown;
  const id = m.id as unknown;
  const idOk = id === undefined || id === null || typeof id === "string" || typeof id === "number";
  const paramsOk =
    params === undefined || (typeof params === "object" && params !== null && !Array.isArray(params));
  return m.jsonrpc === "2.0" && typeof m.method === "string" && paramsOk && idOk;
}

/** Every tool once, by name: a plugin cannot replace a core tool or another plugin's tool. */
function uniqueTools(extra: readonly McpTool[]): McpTool[] {
  const all = [...CORE_TOOLS, ...extra];
  const seen = new Set<string>();
  for (const t of all) {
    if (seen.has(t.name)) throw new Error(`MCP tool "${t.name}" is registered twice`);
    seen.add(t.name);
  }
  return all;
}

/** Core writes only touch drafts (ADR 0007), so they are not destructive. Other tools keep the MCP default. */
function hintsOf(t: McpTool) {
  if (t.readOnly) return { readOnlyHint: true };
  return CORE_TOOLS.includes(t) ? { readOnlyHint: false, destructiveHint: false } : undefined;
}

/** Builds the MCP server once at startup; `handle` is then called per request and keeps no state. */
export function createMcpServer(options: McpOptions = {}): McpServer {
  const tools = uniqueTools(options.tools ?? []);
  const guides = buildGuides([PAGES_GUIDE, ...(options.guides ?? [])]);
  const resources = options.resources ?? [];
  const serverInfo = { name: "pagewell", version: options.serverVersion ?? "0.0.0" };
  const toolNames = tools.map((t) => t.name);
  const toolList = tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: toJsonSchema(t.input),
    annotations: hintsOf(t),
    ...(t.ui && { _meta: { ui: { resourceUri: t.ui } } }),
  }));

  const callOf = (req: McpRequest): McpCall => ({
    deps: req.deps,
    actor: req.actor,
    adminUrl: req.adminUrl ?? req.deps.config.adminOrigin,
    siteOrigin: req.siteOrigin,
    toolNames,
    guides,
  });

  const context = { tools, guides, resources, serverInfo, toolList, callOf };
  return { tools, handle: (message, request) => handleMessage(context, message, request) };
}

type Context = {
  tools: readonly McpTool[];
  guides: Readonly<Record<string, Guide>>;
  resources: readonly StaticResource[];
  serverInfo: { name: string; version: string };
  toolList: unknown[];
  callOf(req: McpRequest): McpCall;
};

/** A core refusal outside `tools/call` is still a JSON-RPC reply, never an HTTP error. */
async function guarded(id: Id, run: () => Promise<McpReply>): Promise<McpReply> {
  try {
    return await run();
  } catch (err) {
    if (!(err instanceof AppError)) throw err;
    return rpcError(id, -32603, err.message);
  }
}

async function handleMessage(ctx: Context, raw: unknown, req: McpRequest): Promise<McpReply | null> {
  // The MCP surface is for AI clients only: the services' drafts-only checks key on this actor type.
  if (req.actor.type !== "ai") throw new Error("The MCP handler needs the AI actor of an access token");
  if (!isMessage(raw)) return rpcError(null, -32600, "Invalid request");
  if (raw.id === undefined) return null;
  const id = raw.id;
  const asked = requestVersion(raw.params);
  if (asked !== undefined && !SUPPORTED_VERSIONS.includes(asked as string)) {
    const data = { supported: SUPPORTED_VERSIONS, requested: String(asked).slice(0, 40) };
    return rpcError(id, UNSUPPORTED_PROTOCOL_VERSION, "Unsupported protocol version", data);
  }
  const stateless = asked === STATELESS_VERSION;
  const reply = await dispatch(ctx, { ...raw, id }, req, stateless);
  return stateless && reply.result !== undefined ? statelessReply(ctx, raw.method, reply) : reply;
}

const listedResource = ({ uri, name, mimeType, description, _meta }: StaticResource) => ({
  uri,
  name,
  mimeType,
  ...(description && { description }),
  ...(_meta && { _meta }),
});

/** Results the stateless revision lets clients cache. */
const CACHEABLE = new Set([
  "server/discover",
  "tools/list",
  "prompts/list",
  "resources/list",
  "resources/read",
]);

/**
 * The stateless revision wants `resultType` on every result and the server's identity in `_meta`. Lists and
 * reads carry a cache hint: not shared (they belong to one site and person) and stale at once, because a
 * plugin or a setting can change them.
 */
function statelessReply(ctx: Context, method: string, reply: McpReply): McpReply {
  const result = reply.result as Record<string, unknown>;
  const cache = CACHEABLE.has(method) ? { ttlMs: 0, cacheScope: "private" } : {};
  const meta = { ...(result._meta as object), "io.modelcontextprotocol/serverInfo": ctx.serverInfo };
  return { ...reply, result: { ...result, ...cache, resultType: "complete", _meta: meta } };
}

async function discoverResult(ctx: Context, req: McpRequest, stateless: boolean) {
  return {
    supportedVersions: SUPPORTED_VERSIONS,
    capabilities: { tools: {}, prompts: {}, resources: {} },
    instructions: await instructionsFor(ctx.callOf(req)),
    // The stateless revision names the server in `_meta` instead.
    ...(!stateless && { serverInfo: ctx.serverInfo }),
  };
}

async function initializeResult(ctx: Context, req: McpRequest, asked: unknown) {
  return {
    protocolVersion: handshakeVersion(asked),
    capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: {} },
    serverInfo: ctx.serverInfo,
    instructions: await instructionsFor(ctx.callOf(req)),
  };
}

async function dispatch(ctx: Context, raw: Message & { id: Id }, req: McpRequest, stateless: boolean) {
  const { id, params } = raw;
  switch (raw.method) {
    case "server/discover":
      return guarded(id, async () => ok(id, await discoverResult(ctx, req, stateless)));
    case "initialize":
      if (stateless) break;
      return guarded(id, async () => ok(id, await initializeResult(ctx, req, params?.protocolVersion)));
    case "ping":
      if (stateless) break;
      return ok(id, {});
    case "prompts/list":
      return ok(id, { prompts: listPrompts() });
    case "prompts/get": {
      const prompt = getPrompt(params?.name);
      return prompt ? ok(id, prompt) : rpcError(id, -32602, "Unknown prompt");
    }
    case "resources/list":
      return ok(id, { resources: [...listResources(ctx), ...ctx.resources.map(listedResource)] });
    case "resources/read":
      return guarded(id, () => readOne(ctx, req, id, params?.uri, stateless));
    case "tools/list":
      return ok(id, { tools: ctx.toolList });
    case "tools/call":
      return ok(id, await callTool(ctx.tools, ctx.callOf(req), params));
  }
  return rpcError(id, -32601, "Method not found");
}

async function readOne(ctx: Context, req: McpRequest, id: Id, uri: unknown, stateless: boolean) {
  const fixed = ctx.resources.find((r) => r.uri === uri);
  if (fixed) {
    const { uri: at, mimeType, text, _meta } = fixed;
    return ok(id, { contents: [{ uri: at, mimeType, text, ...(_meta && { _meta }) }] });
  }
  const resource = await readResource(ctx.callOf(req), uri);
  // The stateless revision moved "not found" to Invalid Params.
  return resource ? ok(id, resource) : rpcError(id, stateless ? -32602 : -32002, "Resource not found");
}
