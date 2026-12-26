import { PluginAdminPageSchema } from "@pagewell/schemas";
import { AppError } from "../errors.js";
import { itemReader } from "../modules/items/items.public.js";
import { loadStoredSettings } from "../modules/settings/settings.load.js";
import { isAiSafe, requirePermission } from "../permissions/permissions.js";
import { blocks } from "./blocks.js";
import type { PluginConfig, PluginContext, PluginDeps, PluginHookHandler } from "./contract.js";
import { addCounter } from "./counters.js";
import { forms } from "./forms.js";
import { head } from "./head.js";
import type { InstalledPlugin } from "./installed.js";
import { checkItemPage } from "./item-pages.js";
import { jobs } from "./jobs.js";
import { parseOrThrow } from "./parse.js";
import { postFields } from "./post-fields.js";
import { samples } from "./samples.js";
import { checkScreenName, screens } from "./screens.js";
import { pluginSettingsIn } from "./settings.js";
import { isPluginOn } from "./state.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";
import { structuredData } from "./structured-data.js";
import { themes } from "./themes.js";
import { words } from "./words.js";

const METHODS = new Set(["GET", "POST", "PUT", "DELETE"]);
const ROUTE_PATH = /^(\/:?[a-z][a-zA-Z0-9-]*){1,6}$/;
const TYPE_NAME = /^[a-z][a-z0-9-]{0,30}$/;
const TOOL_NAME = /^[a-z][a-z0-9_]{0,30}$/;

/** Prefix of the plugin's permissions, tables and MCP tools: the id with `-` as `_`. */
export const pluginPrefix = (id: string) => id.replaceAll("-", "_");

/** The non-secret settings: plugin code never sees `authSecret` (ADR 0029). */
export const pluginConfig = ({
  env,
  adminOrigin,
  siteOrigin,
  allowedPlugins,
}: PluginConfig): PluginConfig => ({
  env,
  adminOrigin,
  ...(siteOrigin && { siteOrigin }),
  ...(allowedPlugins && { allowedPlugins }),
});

/** The request's services for plugin code, without the server secret. */
export const pluginDeps = (deps: PluginDeps): PluginDeps => ({ ...deps, config: pluginConfig(deps.config) });

export function fail(id: string, message: string): never {
  throw new Error(`Plugin ${id}: ${message}`);
}

export type Collector = {
  plugin: InstalledPlugin;
  /** Refuses calls after `setup` returned, and the same thing registered twice. */
  claim(key?: string): void;
  /** Refuses a permission that neither core nor this plugin defines (a typo would lock the route). */
  known(permission: string): void;
};

function routes({ plugin, claim, known }: Collector): PluginContext["routes"] {
  const check = (kind: string, method: string, path: string) => {
    if (!METHODS.has(method) || !ROUTE_PATH.test(path)) fail(plugin.id, `invalid route: ${method} ${path}`);
    claim(`${kind} route ${method} ${path}`);
  };
  return {
    admin(route) {
      check("admin", route.method, route.path);
      known(route.permission);
      if (route.method === "GET" && route.input) fail(plugin.id, `a GET route has no body: ${route.path}`);
      plugin.adminRoutes.push({
        method: route.method,
        path: route.path,
        permission: route.permission,
        async run({ body, params, deps, actor }) {
          if (!(await pluginIsOn(deps, plugin.id))) throw offPluginRoute();
          requirePermission(actor, route.permission);
          const input = route.input ? parseOrThrow(route.input, body, "Invalid input") : (undefined as never);
          return route.handler({ input, params, deps: pluginDeps(deps), actor });
        },
      });
    },
    public(route) {
      check("public", "GET", route.path);
      plugin.publicRoutes.push({
        path: route.path,
        async run({ params, query, deps }) {
          // One settings query answers both: is the plugin on, and what are its settings.
          const { settings } = await loadStoredSettings(deps);
          if (!isPluginOn(settings.plugins, plugin.id)) throw offPluginRoute();
          const { clock, log } = deps;
          const config = pluginConfig(deps.config);
          return route.handler({
            params,
            query,
            read: itemReader(deps.db),
            settings: (schema) => pluginSettingsIn(settings, plugin.id, schema),
            deps: { clock, config, log },
          });
        },
      });
    },
  };
}

function mcp({ plugin, claim, known }: Collector): PluginContext["mcp"] {
  return {
    tool(tool) {
      if (!TOOL_NAME.test(tool.name) || !tool.description.trim()) fail(plugin.id, "invalid MCP tool");
      claim(`tool ${tool.name}`);
      known(tool.permission);
      // Drafts only (ADR 0007): a tool can never be tied to publish, delete, settings or users.
      if (!isAiSafe(tool.permission)) fail(plugin.id, `MCP tool permission is not AI-safe: ${tool.name}`);
      plugin.mcpTools.push({
        name: `${pluginPrefix(plugin.id)}_${tool.name}`,
        description: tool.description,
        ...(tool.readOnly && { readOnly: true }),
        input: tool.input,
        permission: tool.permission,
        async handler(input, call) {
          if (!(await pluginIsOn(call.deps, plugin.id))) {
            throw new AppError(
              "forbidden",
              `The app "${plugin.about.name}" is off; the owner can turn it on`,
            );
          }
          requirePermission(call.actor, tool.permission);
          const parsed = parseOrThrow(tool.input, input, "Invalid tool input");
          return tool.handler(parsed, { deps: pluginDeps(call.deps), actor: call.actor });
        },
      });
    },
  };
}

function contentTypes({ plugin, claim, known }: Collector): PluginContext["contentTypes"] {
  return {
    register(def) {
      if (!TYPE_NAME.test(def.name)) fail(plugin.id, "invalid content type name");
      if (!def.label.trim() || def.label.length > 60) fail(plugin.id, "invalid content type label");
      claim(`content type ${def.name}`);
      known(def.edit);
      known(def.publish);
      // A person makes things live: the publish permission can never reach the AI.
      if (isAiSafe(def.publish)) fail(plugin.id, `publish permission must not be AI-safe: ${def.publish}`);
      if (def.page) checkItemPage(plugin.id, def.page as never);
      const type = { id: `${plugin.id}:${def.name}`, ...def };
      plugin.contentTypes.push(type);
      return type;
    },
  };
}

export function context(c: Collector): PluginContext {
  const { plugin, claim } = c;
  return {
    hooks: {
      on(event, handler) {
        claim();
        plugin.hooks.push({ event, handler: handler as PluginHookHandler<never> });
      },
    },
    routes: routes(c),
    contentTypes: contentTypes(c),
    forms: forms(c),
    mcp: mcp(c),
    blocks: blocks(c),
    themes: themes(c),
    jobs: jobs(c),
    screens: screens(c),
    samples: samples(c),
    head: head(c),
    structuredData: structuredData(c),
    postFields: postFields(c),
    words: words(c),
    guides: {
      add(guide) {
        // Guide ids are lowercase letters and hyphens (the `get_guide` input); core checks the rest.
        if (!guide.id.startsWith(`${plugin.id}-`)) fail(plugin.id, `guide id must start with ${plugin.id}-`);
        claim(`guide ${guide.id}`);
        plugin.guides.push(guide);
      },
    },
    admin: {
      page(page) {
        const parsed = PluginAdminPageSchema.safeParse(page);
        if (!parsed.success) fail(plugin.id, `invalid admin page: ${page.name}`);
        checkScreenName(plugin.id, parsed.data.name);
        claim(`admin page ${parsed.data.name}`);
        plugin.adminPages.push(parsed.data);
      },
      counter: (counter) => addCounter(c, counter),
    },
  };
}
