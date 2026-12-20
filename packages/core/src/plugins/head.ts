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
import { isPluginOn } from "./state.js";

// Tags plugins add to the <head> of live pages (ADR 0038), kept for the whole process like plugin
// blocks: the page renderer asks for them with the site's settings, with no registry at hand.

/** One plugin's head part, with its settings schema; `hosts` are what the page CSP allows. */
export type PluginHeadEntry = PluginHeadDef & { pluginId: string; settings?: Parser };

const entries = new Map<string, PluginHeadEntry>();

/** Keeps a plugin's head part for the process (a second registry with the same plugin replaces it). */
export function registerPluginHead(plugin: InstalledPlugin): void {
  if (plugin.head) entries.set(plugin.id, plugin.head);
}

/**
 * `head.add`: once per plugin. The hosts are checked at start; the CSP of live pages allows only
 * the hosts of installed plugins, so a tag can never load from anywhere else.
 */
export function head({ plugin, claim }: Collector): PluginContext["head"] {
  return {
    add(def) {
      const hosts = [...def.scriptHosts, ...(def.connectHosts ?? [])];
      if (def.scriptHosts.length === 0 || hosts.length > 5) fail(plugin.id, "head: 1 to 5 hosts");
      if (!hosts.every((h) => HeadHostSchema.safeParse(h).success)) fail(plugin.id, "head: invalid host");
      if (typeof def.tags !== "function") fail(plugin.id, "head: tags must be a function");
      claim("head");
      const { settings } = plugin;
      plugin.head = { ...def, pluginId: plugin.id, ...(settings && { settings }) };
    },
  };
}

/** A tag passes the allow-list, and its address is on a host the plugin declared. */
function allowed(entry: PluginHeadEntry, tag: unknown): tag is HeadTag {
  const parsed = HeadTagSchema.safeParse(tag);
  if (!parsed.success) return false;
  const t = parsed.data;
  if (t.kind === "script") return entry.scriptHosts.includes(headUrlHost(t.src));
  if (t.kind === "link")
    return [...entry.scriptHosts, ...(entry.connectHosts ?? [])].includes(headUrlHost(t.href));
  return true;
}

/** The plugin's tags for these settings; a throwing plugin or a tag off the allow-list adds nothing. */
function tagsOf(entry: PluginHeadEntry, settings: Settings): { tags: HeadTag[]; refused: number } {
  const stored = settings.pluginSettings[entry.pluginId];
  const parsed = entry.settings ? entry.settings.safeParse(stored) : { success: true as const, data: stored };
  let made: readonly unknown[];
  try {
    made = entry.tags(parsed.success ? parsed.data : undefined);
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
