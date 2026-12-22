import type { PluginAbout, PluginState } from "@pagewell/schemas";
import type { InstalledPlugin } from "./installed.js";
import { isPluginOn } from "./state.js";

// The installed plugins ("apps" for the owner) as the AI sees them, kept for the whole process like plugin
// blocks. The tools and guides of an app that is off are hidden, so this list is how the AI knows of it.

const kept = new Map<string, PluginAbout>();

/** Keeps a plugin's words from the Apps screen (a second registry with the same plugin replaces them). */
export function registerInstalledApp({ id, about }: InstalledPlugin): void {
  kept.set(id, about);
}

export type InstalledApp = { name: string; what: string; adds: string; on: boolean };

/** Every installed app with its on/off state, in the order of the site's config. */
export const installedApps = (state: PluginState): InstalledApp[] =>
  [...kept].map(([id, { name, what, adds }]) => ({ name, what, adds, on: isPluginOn(state, id) }));
