import { type Locale, type Settings, StructuredDataSchema } from "@pagewell/schemas";
import type { LivePostFields } from "../modules/live/live.post-fields.js";
import { type Collector, fail } from "./context.js";
import type { Parser, PluginContext, PostStructuredDataCall, StructuredDataMaker } from "./contract.js";
import type { InstalledPlugin } from "./installed.js";
import type { ItemPageEntry } from "./item-pages.js";
import { pluginSettingsIn } from "./settings.js";
import { isPluginOn } from "./state.js";

// schema.org structured data plugins add to live pages: their own item pages and core posts. Kept for
// the process like head tags, since the post route has no registry at hand. Built only from what a
// live page already shows (published rows), checked on every page, and dropped when it does not fit.

/** One plugin's maker for core posts, with its settings schema. */
export type PostStructuredDataEntry = {
  pluginId: string;
  settings?: Parser;
  make: StructuredDataMaker<PostStructuredDataCall>;
};

const postMakers = new Map<string, PostStructuredDataEntry>();

/** Keeps a plugin's post maker for the process (a second registry with the same plugin replaces it). */
export function registerPluginStructuredData(plugin: InstalledPlugin): void {
  if (plugin.postStructuredData) postMakers.set(plugin.id, plugin.postStructuredData);
}

/** `structuredData.posts`: once per plugin. */
export function structuredData({ plugin, claim }: Collector): PluginContext["structuredData"] {
  return {
    posts(make) {
      if (typeof make !== "function") fail(plugin.id, "structuredData.posts takes a function");
      claim("structured data for posts");
      const { settings } = plugin;
      plugin.postStructuredData = { pluginId: plugin.id, make, ...(settings && { settings }) };
    },
  };
}

type Checked = Readonly<Record<string, unknown>>;

/** The node if it runs and fits `StructuredDataSchema`; `undefined` (and `onRefused`) otherwise. */
function checked(make: () => unknown, onRefused: () => void): Checked | undefined {
  let made: unknown;
  try {
    made = make();
  } catch {
    onRefused();
    return undefined;
  }
  if (made === null || made === undefined) return undefined;
  const parsed = StructuredDataSchema.safeParse(made);
  if (parsed.success) return parsed.data;
  onRefused();
  return undefined;
}

const settingsOf = (settings: Settings, pluginId: string) => (schema: Parser<unknown>) =>
  pluginSettingsIn(settings, pluginId, schema);

/**
 * The structured data of one live post: the first plugin that is on and gives a node that fits.
 * `onRefused` hears of a plugin whose node was dropped (a log line, never a broken page).
 */
export function postStructuredData(
  settings: Settings,
  call: Omit<PostStructuredDataCall, "settings" | "fields"> & { postFields: LivePostFields },
  onRefused?: (pluginId: string) => void,
): Checked | undefined {
  const { postFields, ...facts } = call;
  for (const entry of postMakers.values()) {
    if (!isPluginOn(settings.plugins, entry.pluginId)) continue;
    const full = {
      ...facts,
      fields: postFields[entry.pluginId] ?? null,
      settings: settingsOf(settings, entry.pluginId),
    } as PostStructuredDataCall;
    const node = checked(
      () => entry.make(full),
      () => onRefused?.(entry.pluginId),
    );
    if (node) return node;
  }
  return undefined;
}

/** The structured data of one live plugin item page, from its content type's `page.structuredData`. */
export function itemStructuredData(
  settings: Settings,
  entry: ItemPageEntry,
  call: { item: unknown; locale: Locale; view: unknown; url: string; imageUrl?: string },
  onRefused?: (pluginId: string) => void,
): Checked | undefined {
  const { page } = entry;
  if (!page.structuredData) return undefined;
  const full = { ...call, settings: settingsOf(settings, entry.pluginId) } as never;
  return checked(
    () => page.structuredData?.(full),
    () => onRefused?.(entry.pluginId),
  );
}
