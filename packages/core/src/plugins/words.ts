import { type Locale, LocaleSchema } from "@pagewell/schemas";
import { type Collector, fail, pluginPrefix } from "./context.js";
import type { PluginContext } from "./contract.js";
import type { InstalledPlugin } from "./installed.js";
import { isPluginOn } from "./state.js";

// A plugin's theme words (ADR 0059): short texts in every language, so a template shows the page's
// language (a "Correction" heading, a "Sold" badge) without a rule that names a language.

/** Key → the text in every locale Pagewell supports. */
export type PluginWords = Readonly<Record<string, Readonly<Record<Locale, string>>>>;

const KEY = /^[a-z][A-Za-z0-9]{0,39}$/;
/** Most words one plugin adds, and the longest text. */
export const PLUGIN_WORDS_MAX = 50;
export const PLUGIN_WORD_CHARS = 200;

const kept = new Map<string, PluginWords>();

function checkWord(pluginId: string, key: string, texts: unknown): void {
  // A key ending in `Html` would print raw in a theme: words are always plain text.
  if (!KEY.test(key) || key.endsWith("Html")) fail(pluginId, `words: "${key}" is not a plain name`);
  for (const locale of LocaleSchema.options) {
    const text = (texts as Record<string, unknown> | null)?.[locale];
    if (typeof text !== "string" || text.trim() === "" || text.length > PLUGIN_WORD_CHARS)
      fail(pluginId, `words.${key}: give ${locale} (1 to ${PLUGIN_WORD_CHARS} characters)`);
  }
}

/** `words.add`: once per plugin, every key a plain name with a text in every supported locale. */
export function words({ plugin, claim }: Collector): PluginContext["words"] {
  return {
    add(list) {
      const keys = Object.keys(list ?? {});
      if (keys.length === 0 || keys.length > PLUGIN_WORDS_MAX)
        fail(plugin.id, `words: 1 to ${PLUGIN_WORDS_MAX} words`);
      for (const key of keys) checkWord(plugin.id, key, list[key]);
      claim("words");
      plugin.words = list;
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
