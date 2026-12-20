import { AppError, getSettings } from "@pagewell/core";
import {
  findPlugin,
  listPlugins,
  matchRoute,
  type PluginRegistry,
  pluginGuides,
  pluginTools,
} from "@pagewell/core/plugins";
import type { McpOptions, McpTool } from "@pagewell/mcp";
import { type Context, Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { requireSession } from "../internal/session.js";

const notFound = () => new AppError("not_found", "Not found");

/** The JSON body of a write; a body that is not JSON is a 400. GET has none. */
async function bodyOf(c: Context<ServerEnv>): Promise<unknown> {
  if (c.req.method === "GET") return undefined;
  const raw = await c.req.text();
  if (raw === "") return undefined;
  try {
    return JSON.parse(raw);
  } catch {
    throw new AppError("validation", "The body is not JSON");
  }
}

/**
 * `/api/admin/plugins`: the Apps list for any signed-in person, and each plugin's routes at
 * `/<id><path>`. The registry wrapped every route with its guards (plugin on, permission, input parse).
 */
export function pluginAdminRoutes(registry: PluginRegistry): Hono<ServerEnv> {
  return new Hono<ServerEnv>()
    .use(requireSession)
    .get("/", async (c) => {
      const { plugins } = (await getSettings(c.get("deps"))).settings;
      return c.json({ items: listPlugins(registry, plugins) });
    })
    .all("/:id/*", async (c) => {
      const plugin = findPlugin(registry, c.req.param("id"));
      if (!plugin) throw notFound();
      const path = c.req.path.slice(`/api/admin/plugins/${plugin.id}`.length);
      const found = matchRoute(plugin.adminRoutes, c.req.method, path);
      if (!found) throw notFound();
      const deps = c.get("deps");
      const answer = await found.route.run({
        body: await bodyOf(c),
        params: found.params,
        deps,
        actor: c.get("actor"),
      });
      return c.json(answer ?? null);
    });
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
