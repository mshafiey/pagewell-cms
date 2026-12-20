import { PluginScreenSchema, type Settings } from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { Deps, SecretFreeDeps } from "../deps.js";
import { loadStoredSettings } from "../modules/settings/settings.load.js";
import { getSettings, updateSettings } from "../modules/settings/settings.service.js";
import { requireHumanPermission } from "../modules/site-changed.js";
import { fail } from "./context.js";
import type { Parser, PluginDefinition } from "./contract.js";
import type { InstalledAdminRoute, InstalledPlugin } from "./installed.js";
import { parseOrThrow } from "./parse.js";
import { checkScreenFields } from "./screens.js";
import { offPluginRoute, pluginIsOn } from "./state-check.js";

// A plugin's own settings (ADR 0039): kept in the core settings under `pluginSettings.<id>`, read
// with the plugin's schema, changed only by people with `settings:manage`. Never a secret.

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

/** The schema's defaults: what it makes of `{}`. The registry checked at start that this parses. */
function defaultsOf<T>(id: string, schema: Parser<T>): T {
  const parsed = schema.safeParse({});
  if (!parsed.success) throw new Error(`Plugin ${id}: settings have no defaults`);
  return parsed.data;
}

/** The plugin's settings in these site settings: the stored value parsed, else the defaults. */
export function pluginSettingsIn<T>(settings: Settings, id: string, schema: Parser<T>): T {
  const parsed = schema.safeParse(settings.pluginSettings[id] ?? {});
  return parsed.success ? parsed.data : defaultsOf(id, schema);
}

/**
 * The plugin's settings, typed by its schema, for admin routes, MCP tools, jobs and hooks (the cached
 * settings, so usually no query). A stored value that no longer fits the schema gives the defaults.
 */
export async function readPluginSettings<T>(deps: SecretFreeDeps, id: string, schema: Parser<T>): Promise<T> {
  return pluginSettingsIn((await getSettings(deps)).settings, id, schema);
}

/** At start: the schema has defaults that the settings store can keep, and the form is valid. */
export function checkPluginSettings(def: PluginDefinition): void {
  if (!def.settings) {
    if (def.settingsFields) fail(def.id, "settingsFields need a settings schema");
    return;
  }
  const defaults = def.settings.safeParse({});
  if (!defaults.success || !isPlainObject(defaults.data))
    fail(def.id, "settings must be an object schema that parses {} (give every field a default)");
  if (def.settingsFields) {
    if (!PluginScreenSchema.shape.fields.safeParse(def.settingsFields).success)
      fail(def.id, "invalid settingsFields");
    checkScreenFields(def.id, "settings", def.settingsFields);
  }
}

/** Replaces the plugin's settings with the parsed body; the other plugins' settings stay as they are. */
async function savePluginSettings(
  deps: SecretFreeDeps,
  actor: Actor,
  id: string,
  schema: Parser,
  body: unknown,
) {
  // An object: the start check made sure; the settings schema checks it again when it stores.
  const values = parseOrThrow(schema, body, "Invalid settings") as Record<string, unknown>;
  // From the database, not the cache, so a stale cache cannot undo another plugin's save.
  const { pluginSettings } = (await loadStoredSettings(deps)).settings;
  // People only, audited, cache replaced and the site version moved: the settings service does all four.
  await updateSettings(deps, actor, { pluginSettings: { ...pluginSettings, [id]: values } });
  return { values };
}

/**
 * `GET` and `PUT /settings` for a plugin with a settings schema: people with `settings:manage` only
 * (never the AI, which has no settings tool either), and a 404 while the plugin is off.
 */
export function settingsRoutes(plugin: InstalledPlugin): InstalledAdminRoute[] {
  const { id, settings: schema } = plugin;
  if (!schema) return [];
  const guard = async (deps: Deps, actor: Actor) => {
    if (!(await pluginIsOn(deps, id))) throw offPluginRoute();
    requireHumanPermission(actor, "settings:manage");
  };
  const permission = "settings:manage";
  return [
    {
      method: "GET",
      path: "/settings",
      permission,
      async run({ deps, actor }) {
        await guard(deps, actor);
        return { values: await readPluginSettings(deps, id, schema) };
      },
    },
    {
      method: "PUT",
      path: "/settings",
      permission,
      async run({ body, deps, actor }) {
        await guard(deps, actor);
        return savePluginSettings(deps, actor, id, schema, body);
      },
    },
  ];
}
