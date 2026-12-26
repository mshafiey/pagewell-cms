import type { Permission, PluginInfo, PluginState } from "@pagewell/schemas";
import type { Deps } from "../deps.js";
import { pluginDeps } from "./context.js";
import type { PluginGuide } from "./contract.js";
import type { InstalledMcpTool, InstalledPlugin, PluginRegistry } from "./installed.js";
import { isPluginOn } from "./state.js";
import { pluginIsOn } from "./state-check.js";

/** A plugin hook may not hold a save: after this long the bus logs it as failed and moves on. */
export const PLUGIN_HOOK_TIMEOUT_MS = 2000;

function withTimeout(id: string, run: () => void | Promise<void>): Promise<void> {
  return new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`Plugin ${id}: hook timed out`)), PLUGIN_HOOK_TIMEOUT_MS);
    Promise.resolve()
      .then(run)
      .then(resolve, reject)
      .finally(() => clearTimeout(timer));
  });
}

/**
 * Per request: puts every plugin hook on this request's bus. Whether the plugin is on is read only
 * when one of its events fires (once per request), so requests without plugin events pay nothing.
 */
export function attachPluginHooks(registry: PluginRegistry, deps: Deps): void {
  const on = new Map<string, Promise<boolean>>();
  const isOn = (id: string) => {
    const known = on.get(id);
    if (known) return known;
    const asked = pluginIsOn(deps, id);
    on.set(id, asked);
    return asked;
  };
  const safe = pluginDeps(deps);
  for (const plugin of registry) {
    for (const { event, handler } of plugin.hooks) {
      deps.hooks.on(event, async (payload) => {
        if (await isOn(plugin.id)) await withTimeout(plugin.id, () => handler(payload as never, safe));
      });
    }
  }
}

/**
 * Every installed plugin with its status, for the Apps screen. An off plugin shows no admin pages or
 * screens; an inbox, and the plugin's own page of that name, only to those `may` open it (its permission).
 */
export function listPlugins(
  registry: PluginRegistry,
  state: PluginState,
  may: (permission: Permission) => boolean = () => true,
): PluginInfo[] {
  return registry.map((plugin) => {
    const on = isPluginOn(state, plugin.id);
    const closed = new Set(plugin.inboxes.flatMap((i) => (may(i.permission) ? [] : [i.name])));
    return {
      id: plugin.id,
      about: plugin.about,
      version: plugin.version,
      plan: plugin.plan,
      status: (on && state[plugin.id]) || "off",
      admin: on ? plugin.adminPages.filter((page) => !closed.has(page.name)) : [],
      screens: on ? plugin.screens : [],
      settings: on ? plugin.settingsFields : [],
      inboxes: on
        ? plugin.inboxes.flatMap(({ permission: _, ...inbox }) => (closed.has(inbox.name) ? [] : [inbox]))
        : [],
      postFields:
        on && plugin.postFields
          ? {
              label: plugin.postFields.label,
              fields: plugin.postFields.fields,
              perLocale: !!plugin.postFields.perLocale,
            }
          : null,
    };
  });
}

/** All plugin MCP tools; each refuses while its plugin is off. */
export const pluginTools = (registry: PluginRegistry): InstalledMcpTool[] =>
  registry.flatMap((p) => p.mcpTools);

/** All plugin guides, for `buildGuides`. */
export const pluginGuides = (registry: PluginRegistry): PluginGuide[] => registry.flatMap((p) => p.guides);

export const findPlugin = (registry: PluginRegistry, id: string): InstalledPlugin | undefined =>
  registry.find((p) => p.id === id);

/** Matches `/a/:b` against a request path below the plugin's base. Params are decoded. */
export function matchPath(pattern: string, path: string): Record<string, string> | null {
  const want = pattern.split("/");
  const have = path.split("/");
  if (want.length !== have.length) return null;
  const params: Record<string, string> = {};
  for (const [i, part] of want.entries()) {
    const value = have[i] ?? "";
    if (part.startsWith(":")) {
      if (!value) return null;
      try {
        params[part.slice(1)] = decodeURIComponent(value);
      } catch {
        return null;
      }
    } else if (part !== value) return null;
  }
  return params;
}

/** The first route whose method and path match, with its params. */
export function matchRoute<R extends { path: string; method?: string }>(
  routes: readonly R[],
  method: string,
  path: string,
): { route: R; params: Record<string, string> } | null {
  for (const route of routes) {
    if (route.method !== undefined && route.method !== method) continue;
    const params = matchPath(route.path, path);
    if (params) return { route, params };
  }
  return null;
}
