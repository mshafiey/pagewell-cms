import {
  type Actor,
  AppError,
  can,
  type Deps,
  getSettings,
  recordAudit,
  requirePermission,
  setPluginOn,
} from "@pagewell/core";
import {
  countWaiting,
  findPlugin,
  isPluginOn,
  listPlugins,
  matchRoute,
  type PluginRegistry,
  pluginGuides,
  pluginTools,
} from "@pagewell/core/plugins";
import type { McpOptions, McpTool } from "@pagewell/mcp";
import { PluginSwitchSchema } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { pluginRoutePath } from "../internal/plugin-path.js";
import { requireSession } from "../internal/session.js";
import { validate } from "../internal/validate.js";

const notFound = () => new AppError("not_found", "Not found");

/** Every plugin write is in the audit log, whoever made it and whatever came of it. */
async function audited<T>(deps: Deps, actor: Actor, meta: Record<string, string>, run: () => Promise<T>) {
  const record = (ok: boolean) =>
    recordAudit(deps, actor, {
      action: "plugin.request",
      targetType: "plugin",
      targetId: meta.plugin,
      meta: { ...meta, ok },
    });
  try {
    const answer = await run();
    await record(true);
    return answer;
  } catch (error) {
    await record(false);
    throw error;
  }
}

/** The JSON body, if any; one that is not JSON is a 400. */
async function bodyOf(c: Context<ServerEnv>): Promise<unknown> {
  const raw = await c.req.text();
  if (raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("validation", "The body is not JSON");
  }
}

/**
 * A visitor's photo of a plugin form entry (ADR 0051): the plugin is on, a person (never the AI) has
 * the form's photo permission. Sent as a private file that no browser runs as a page.
 */
async function formPhoto(c: Context<ServerEnv>, registry: PluginRegistry): Promise<Response> {
  const plugin = findPlugin(registry, c.req.param("id") ?? "");
  const photos = plugin?.publicForms.find((f) => f.name === c.req.param("form"))?.photos;
  const deps = c.get("deps");
  if (!plugin || !photos || !isPluginOn((await getSettings(deps)).settings.plugins, plugin.id))
    throw notFound();
  const actor = c.get("actor");
  requirePermission(actor, photos.permission);
  if (actor.type === "ai") throw new AppError("forbidden", "You do not have permission to do this");
  const file = await photos.read(c.env.platform.storage, c.req.param("name") ?? "");
  if (!file) throw notFound();
  return new Response(file.body, {
    headers: {
      "content-type": file.contentType ?? "application/octet-stream",
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
      "content-security-policy": "default-src 'none'; sandbox",
    },
  });
}

/**
 * `/api/admin/plugins`: the Apps list for any signed-in person, and each plugin's routes at
 * `/<id><path>`. `PUT /<id>` is core's and turns the plugin on or off: a plugin's path is never empty,
 * so the two cannot meet. The registry wrapped every route with its guards (plugin on, permission, input parse).
 */
export function pluginAdminRoutes(registry: PluginRegistry): Hono<ServerEnv> {
  return new Hono<ServerEnv>()
    .use(requireSession)
    .get("/", async (c) => {
      const { plugins } = (await getSettings(c.get("deps"))).settings;
      // The settings forms only for those who may open them (people with `settings:manage`).
      const actor = c.get("actor");
      const manage = can(actor, "settings:manage");
      const items = listPlugins(registry, plugins, (p) => can(actor, p)).map((p) =>
        manage ? p : { ...p, settings: [] },
      );
      return c.json({ items });
    })
    .get("/waiting", async (c) => {
      // The numbers on "Your site" (ADR 0105): each only for a person with its counter's permission.
      const deps = c.get("deps");
      const { plugins } = (await getSettings(deps)).settings;
      const items = await countWaiting(registry, plugins, deps, (p) => can(c.get("actor"), p));
      return c.json({ items });
    })
    .put("/:id", validate("json", PluginSwitchSchema), async (c) => {
      const plugin = findPlugin(registry, c.req.param("id"));
      if (!plugin) throw notFound();
      await setPluginOn(c.get("deps"), c.get("actor"), plugin.id, c.req.valid("json").on);
      return c.body(null, 204);
    })
    .get("/:id/forms/:form/photos/:name", (c) => formPhoto(c, registry))
    .all("/:id/*", async (c) => {
      const plugin = findPlugin(registry, c.req.param("id"));
      const path = plugin && pluginRoutePath(c.req.url, "/api/admin/plugins", plugin.id);
      const found = plugin && path && matchRoute(plugin.adminRoutes, c.req.method, path);
      if (!plugin || !found) throw notFound();
      const deps = c.get("deps");
      const actor = c.get("actor");
      const query = new URL(c.req.url).searchParams;
      const run = async () =>
        found.route.run({ body: await bodyOf(c), params: found.params, query, deps, actor });
      const meta = { plugin: plugin.id, method: c.req.method, route: found.route.path };
      const answer = c.req.method === "GET" ? await run() : await audited(deps, actor, meta, run);
      return c.json(answer ?? null);
    });
}

/** Per MCP request: the tool names and guide ids of the plugins that are off, so the AI never sees them. */
export async function offPluginNames(registry: PluginRegistry, deps: Deps): Promise<ReadonlySet<string>> {
  if (registry.length === 0) return new Set();
  const { plugins } = (await getSettings(deps)).settings;
  const off = registry.filter((plugin) => !isPluginOn(plugins, plugin.id));
  return new Set(off.flatMap((p) => [...p.mcpTools.map((t) => t.name), ...p.guides.map((g) => g.id)]));
}

/** The app's MCP options plus the plugins' tools and guides. Each plugin tool refuses while its plugin is off. */
export function pluginMcpOptions(registry: PluginRegistry, options: McpOptions = {}): McpOptions {
  const tools: McpTool[] = pluginTools(registry).map((tool) => ({
    name: tool.name,
    description: tool.description,
    ...(tool.readOnly && { readOnly: true }),
    input: tool.input,
    handler: (input: unknown, call) => tool.handler(input, { deps: call.deps, actor: call.actor }),
  }));
  return {
    ...options,
    tools: [...(options.tools ?? []), ...tools],
    guides: [...(options.guides ?? []), ...pluginGuides(registry)],
  };
}
