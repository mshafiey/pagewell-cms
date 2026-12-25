import { type Actor, AppError, type Deps, PAGES_GUIDE } from "@pagewell/core";
import { adminUrlOf } from "@pagewell/core/ports";
import { buildGuides, type Guide } from "@pagewell/knowledge";
import { siteShortName, toJsonSchema } from "@pagewell/schemas";
import { callTool } from "./call-tool.js";
import {
  getPrompt,
  instructionsFor,
  listPrompts,
  listResources,
  readResource,
  siteUrlOf,
} from "./guidance.js";
import { PREVIEW_VIEW_URI, previewView } from "./internal/preview-view.js";
import type { McpCall, McpTool } from "./tool.js";
import { CORE_TOOLS } from "./tools/index.js";
import { type McpRender, renderTools } from "./tools/render.js";
import {
  handshakeVersion,
  requestVersion,
  STATELESS_VERSION,
  SUPPORTED_VERSIONS,
  UNSUPPORTED_PROTOCOL_VERSION,
} from "./versions.js";

export type McpOptions = {
  /** The page renderer: with it the server also offers `get_site_data` and `preview_theme`. */
  render?: McpRender;
  /** Tools beyond core, such as plugin tools. Names are unique. */
  tools?: readonly McpTool[];
  /** Guides beyond core and the page-block guide, such as plugin guides and packs. */
  guides?: readonly Guide[];
  /** Reported as `serverInfo.version`. */
  serverVersion?: string;
};

/** What one HTTP request brings: the platform's services, the AI actor of the token and the addresses. */
export type McpRequest = {
  deps: Deps;
  actor: Actor;
  /** The public site's address, or null when it is not known. */
  siteOrigin: string | null;
  /** Tool names and guide ids left out of this request, such as those of a plugin that is off. */
  hidden?: ReadonlySet<string>;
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
function uniqueTools(options: McpOptions): McpTool[] {
  const rendered = options.render ? renderTools(options.render) : [];
  const all = [...CORE_TOOLS, ...rendered, ...(options.tools ?? [])];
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
  const tools = uniqueTools(options);
  const guides = buildGuides([PAGES_GUIDE, ...(options.guides ?? [])]);
  const hasView = options.render !== undefined;
  const version = options.serverVersion ?? "0.0.0";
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
    adminUrl: adminUrlOf(req.deps.config),
    siteOrigin: req.siteOrigin,
    toolNames: req.hidden ? toolNames.filter((name) => !req.hidden?.has(name)) : toolNames,
    guides: req.hidden
      ? Object.fromEntries(Object.entries(guides).filter(([id]) => !req.hidden?.has(id)))
      : guides,
  });

  const context = { tools, guides, hasView, version, toolList, callOf };
  return { tools, handle: (message, request) => handleMessage(context, message, request) };
}

type Context = {
  tools: readonly McpTool[];
  guides: Readonly<Record<string, Guide>>;
  /** The preview tool's chat view is served as a resource. */
  hasView: boolean;
  version: string;
  toolList: { name: string }[];
  callOf(req: McpRequest): McpCall;
};

/** Who answers: named by its address, because an AI app may hold the sites of one owner side by side. */
function serverInfoOf({ version }: Context, req: McpRequest) {
  const websiteUrl = siteUrlOf(req);
  const { host } = new URL(websiteUrl);
  return { name: host, title: siteShortName(host), version, websiteUrl };
}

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
  return stateless && reply.result !== undefined
    ? statelessReply(serverInfoOf(ctx, req), raw.method, reply)
    : reply;
}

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
function statelessReply(
  serverInfo: ReturnType<typeof serverInfoOf>,
  method: string,
  reply: McpReply,
): McpReply {
  const result = reply.result as Record<string, unknown>;
  const cache = CACHEABLE.has(method) ? { ttlMs: 0, cacheScope: "private" } : {};
  const meta = { ...(result._meta as object), "io.modelcontextprotocol/serverInfo": serverInfo };
  return { ...reply, result: { ...result, ...cache, resultType: "complete", _meta: meta } };
}

async function discoverResult(ctx: Context, req: McpRequest, stateless: boolean) {
  return {
    supportedVersions: SUPPORTED_VERSIONS,
    capabilities: { tools: {}, prompts: {}, resources: {} },
    instructions: await instructionsFor(ctx.callOf(req)),
    // The stateless revision names the server in `_meta` instead.
    ...(!stateless && { serverInfo: serverInfoOf(ctx, req) }),
  };
}

async function initializeResult(ctx: Context, req: McpRequest, asked: unknown) {
  return {
    protocolVersion: handshakeVersion(asked),
    capabilities: { tools: { listChanged: false }, prompts: { listChanged: false }, resources: {} },
    serverInfo: serverInfoOf(ctx, req),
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
      return ok(id, { resources: resourceList(ctx, req) });
    case "resources/read":
      return guarded(id, () => readOne(ctx, req, id, params?.uri, stateless));
    case "tools/list":
      return ok(id, { tools: shown(ctx.toolList, req) });
    case "tools/call":
      return ok(id, await callTool(shown(ctx.tools, req), ctx.callOf(req), params));
  }
  return rpcError(id, -32601, "Method not found");
}

const shown = <T extends { name: string }>(list: readonly T[], req: McpRequest): readonly T[] =>
  req.hidden ? list.filter((t) => !req.hidden?.has(t.name)) : list;

function resourceList(ctx: Context, req: McpRequest) {
  const call = ctx.callOf(req);
  const view = ctx.hasView ? [previewView(call.deps.config.adminOrigin).listed] : [];
  return [...listResources(call), ...view];
}

async function readOne(ctx: Context, req: McpRequest, id: Id, uri: unknown, stateless: boolean) {
  const call = ctx.callOf(req);
  if (ctx.hasView && uri === PREVIEW_VIEW_URI)
    return ok(id, { contents: [previewView(call.deps.config.adminOrigin).content] });
  const resource = await readResource(call, uri);
  // The stateless revision moved "not found" to Invalid Params.
  return resource ? ok(id, resource) : rpcError(id, stateless ? -32602 : -32002, "Resource not found");
}
