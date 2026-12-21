import { type Locale, PluginWordsSchema } from "@pagewell/schemas";
import { type Collector, fail, pluginPrefix } from "./context.js";
import type { PluginContext } from "./contract.js";
import type { InstalledPlugin } from "./installed.js";
import { isPluginOn } from "./state.js";

// A plugin's theme words (ADR 0059): short texts in every language, so a template shows the page's
// language (a "Correction" heading, a "Sold" badge) without a rule that names a language.

/** Key → the text in every locale Pagewell supports. */
export type PluginWords = Readonly<Record<string, Readonly<Record<Locale, string>>>>;

const kept = new Map<string, PluginWords>();

/** `words.add`: once per plugin, checked by `PluginWordsSchema` (no link, load or raw field names). */
export function words({ plugin, claim }: Collector): PluginContext["words"] {
  return {
    add(list) {
      const parsed = PluginWordsSchema.safeParse(list);
      if (!parsed.success) {
        const issue = parsed.error.issues[0];
        fail(plugin.id, `words${issue?.path.length ? `.${issue.path.join(".")}` : ""}: ${issue?.message}`);
      }
      claim("words");
      plugin.words = parsed.data as PluginWords;
    },
  };
}

/** Keeps a plugin's words for the process (a second registry with the same plugin replaces them). */
export function registerPluginWords(plugin: InstalledPlugin): void {
  if (plugin.words) kept.set(plugin.id, plugin.words);
}

/** The words of the plugins that are on, in one locale: `{ <plugin id, - → _>: { key: text } }`. */
export function pluginWordsIn(plugins: Parameters<typeof isPluginOn>[0], locale: Locale) {
  const out: Record<string, Record<string, string>> = {};
  for (const [id, list] of kept) {
    if (!isPluginOn(plugins, id)) continue;
    out[pluginPrefix(id)] = Object.fromEntries(Object.entries(list).map(([k, t]) => [k, t[locale]]));
  }
  return out;
}
