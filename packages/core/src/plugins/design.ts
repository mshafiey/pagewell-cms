import {
  type DesignBlock,
  type DesignTheme,
  type PluginState,
  type ThemeFiles,
  type ThemeIssue,
  toJsonSchema,
} from "@pagewell/schemas";
import { fieldList } from "../blocks/fields.js";
import { type PluginBlockEntry, pluginBlockEntries } from "../blocks/plugin-blocks.js";
import type { Deps } from "../deps.js";
import { getSettings } from "../modules/settings/settings.service.js";
import type { InstalledPlugin } from "./installed.js";
import { isPluginOn } from "./state.js";

// What the AI's design tools say about plugins (ADR 0044): the blocks and themes of the plugins that are
// on. Every word comes from plugin code, never from visitors or page content.

type ThemeEntry = DesignTheme & { pluginId: string };

/** Plugin themes for the whole process, like plugin blocks; kept by id, so a second registry replaces. */
const themes = new Map<string, ThemeEntry>();

export function registerPluginThemes(plugin: InstalledPlugin): void {
  for (const t of plugin.themes) {
    const description = t.description === undefined ? {} : { description: t.description };
    themes.set(t.id, { pluginId: plugin.id, id: t.id, name: t.theme.name, ...description });
  }
}

/** Field lists per kind: a JSON Schema costs milliseconds to build, so once per process. */
const fieldTexts = new Map<string, string>();

/** `name*: type, …` from the block's schema; a parser that is not a Zod schema shows the sample's names. */
function fieldText(entry: PluginBlockEntry): string {
  let text = fieldTexts.get(entry.kind);
  if (text === undefined) {
    text = fieldList(toJsonSchema(entry.fields)) || Object.keys(entry.sample).join(", ");
    fieldTexts.set(entry.kind, text);
  }
  return text;
}

export type PluginDesign = { blocks: DesignBlock[]; themes: DesignTheme[] };

/** The blocks and themes of the plugins that are on, short enough for every design call. */
export function pluginDesign(plugins: PluginState): PluginDesign {
  const blocks = pluginBlockEntries()
    .filter((b) => isPluginOn(plugins, b.pluginId))
    .map((b) => ({
      kind: b.kind,
      label: b.label,
      description: b.description,
      fields: fieldText(b),
      sample: b.sample,
      plugin: b.pluginId,
      ...(b.adds && { adds: b.adds }),
    }));
  const on = [...themes.values()].filter((t) => isPluginOn(plugins, t.pluginId));
  return { blocks, themes: on.map(({ pluginId: _plugin, ...theme }) => theme) };
}

/** The same, with the site's plugin switches (cached settings: no query on a hit). */
export async function readPluginDesign(deps: Deps): Promise<PluginDesign> {
  return pluginDesign((await getSettings(deps)).settings.plugins);
}

/** A note per plugin block the theme does not draw itself: the plugin's template draws it, the theme may restyle it. */
export function pluginBlockNotes(files: ThemeFiles, blocks: readonly DesignBlock[]): ThemeIssue[] {
  return blocks
    .filter((b) => !(`section-${b.kind}.html` in files))
    .map((b) => ({
      file: `section-${b.kind}.html`,
      level: "note",
      message: `The ${b.plugin} plugin draws ${b.kind} sections with its own template; add this file to restyle them`,
    }));
}
