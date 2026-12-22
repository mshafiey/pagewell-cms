import {
  HEAD_TAGS_MAX,
  HeadHostSchema,
  type HeadTag,
  HeadTagSchema,
  headUrlHost,
  type Settings,
} from "@pagewell/schemas";
import { type Collector, fail } from "./context.js";
import type { Parser, PluginContext, PluginHeadDef } from "./contract.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";
import { pluginSettingsIn } from "./settings.js";
import { isPluginOn } from "./state.js";

// Tags plugins add to the <head> of live pages (ADR 0038), kept for the whole process like plugin
// blocks: the page renderer asks for them with the site's settings, with no registry at hand.

/** One plugin's head part, with its settings schema; `hosts` are what the page CSP allows. */
export type PluginHeadEntry = PluginHeadDef & { pluginId: string; settings?: Parser };

const SCRIPT_NAME = /^[a-z][a-z0-9-]{0,29}$/;
const SCRIPTS_MAX = 5;
const SCRIPT_MAX_CHARS = 20_000;

const entries = new Map<string, PluginHeadEntry>();

/** Keeps a plugin's head part for the process (a second registry with the same plugin replaces it). */
export function registerPluginHead(plugin: InstalledPlugin): void {
  if (plugin.head) entries.set(plugin.id, plugin.head);
}

/** The address on the site of a plugin's own script file, for a tag's `src` (ADR 0081). */
export const pluginScriptPath = (pluginId: string, name: string): string =>
  `/api/public/plugins/${pluginId}/scripts/${name}.js`;

function checkScripts(pluginId: string, scripts: Readonly<Record<string, string>>): void {
  const files = Object.entries(scripts);
  if (files.length === 0 || files.length > SCRIPTS_MAX) fail(pluginId, `head: 1 to ${SCRIPTS_MAX} scripts`);
  for (const [name, code] of files) {
    if (!SCRIPT_NAME.test(name)) fail(pluginId, `head: invalid script name ${name}`);
    if (typeof code !== "string" || code === "" || code.length > SCRIPT_MAX_CHARS)
      fail(pluginId, `head: script ${name} must be 1 to ${SCRIPT_MAX_CHARS} characters`);
  }
}

/**
 * `head.add`: once per plugin. The hosts are checked at start; the CSP of live pages allows only
 * the site itself and the hosts of installed plugins, so a tag can never load from anywhere else.
 */
export function head({ plugin, claim }: Collector): PluginContext["head"] {
  return {
    add(def) {
      const hosts = [...def.scriptHosts, ...(def.connectHosts ?? [])];
      if (def.scripts) checkScripts(plugin.id, def.scripts);
      const noScript = def.scriptHosts.length === 0 && !def.scripts;
      if (noScript || hosts.length > 5) fail(plugin.id, "head: 1 to 5 hosts");
      if (!hosts.every((h) => HeadHostSchema.safeParse(h).success)) fail(plugin.id, "head: invalid host");
      if (typeof def.tags !== "function") fail(plugin.id, "head: tags must be a function");
      claim("head");
      const { settings } = plugin;
      plugin.head = { ...def, pluginId: plugin.id, ...(settings && { settings }) };
    },
  };
}

/** One of the plugin's own script files, by the address in a tag. */
const isOwnScript = ({ pluginId, scripts = {} }: PluginHeadEntry, src: string): boolean =>
  Object.keys(scripts).some((name) => src === pluginScriptPath(pluginId, name));

/** A tag passes the allow-list, and its address is the plugin's own script or on a host it declared. */
function allowed(entry: PluginHeadEntry, tag: unknown): tag is HeadTag {
  const parsed = HeadTagSchema.safeParse(tag);
  if (!parsed.success) return false;
  const t = parsed.data;
  if (t.kind === "script") return isOwnScript(entry, t.src) || entry.scriptHosts.includes(headUrlHost(t.src));
  if (t.kind === "link")
    return [...entry.scriptHosts, ...(entry.connectHosts ?? [])].includes(headUrlHost(t.href));
  return true;
}

/** The plugin's tags for these settings; a throwing plugin or a tag off the allow-list adds nothing. */
function tagsOf(entry: PluginHeadEntry, settings: Settings): { tags: HeadTag[]; refused: number } {
  const { pluginId, settings: schema } = entry;
  let made: readonly unknown[];
  try {
    made = entry.tags(
      schema ? pluginSettingsIn(settings, pluginId, schema) : settings.pluginSettings[pluginId],
    );
  } catch {
    return { tags: [], refused: 1 };
  }
  if (!Array.isArray(made)) return { tags: [], refused: 1 };
  const tags = made.slice(0, HEAD_TAGS_MAX).filter((t) => allowed(entry, t));
  return { tags, refused: made.length - tags.length };
}

/**
 * The head tags of the plugins that are on, for one live page. `onRefused` hears of a plugin whose
 * tags were dropped (so a broken plugin shows in the log, never on the page).
 */
export function pluginHeadTags(settings: Settings, onRefused?: (pluginId: string) => void): HeadTag[] {
  const out: HeadTag[] = [];
  for (const entry of entries.values()) {
    if (!isPluginOn(settings.plugins, entry.pluginId)) continue;
    const { tags, refused } = tagsOf(entry, settings);
    if (refused > 0) onRefused?.(entry.pluginId);
    out.push(...tags);
  }
  return out;
}

/** The hosts the page CSP allows for scripts and their requests: every installed plugin's, on or off. */
export function pluginHeadHosts(registry: PluginRegistry): { script: string[]; connect: string[] } {
  const heads = registry.flatMap((p) => (p.head ? [p.head] : []));
  return {
    script: [...new Set(heads.flatMap((h) => h.scriptHosts))],
    connect: [...new Set(heads.flatMap((h) => [...h.scriptHosts, ...(h.connectHosts ?? [])]))],
  };
}

/** The code of an installed plugin's own script file at this address, or null. Never holds settings. */
export function pluginScript(registry: PluginRegistry, path: string): string | null {
  for (const { id, head: entry } of registry) {
    for (const [name, code] of Object.entries(entry?.scripts ?? {})) {
      if (path === pluginScriptPath(id, name)) return code;
    }
  }
  return null;
}
