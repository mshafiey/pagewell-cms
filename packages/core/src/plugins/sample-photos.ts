import { LocaleSchema, MediaAltSchema } from "@pagewell/schemas";
import { fail } from "./context.js";
import type { PluginSamplePhoto } from "./contract.js";
import type { InstalledPlugin } from "./installed.js";

// Pictures a plugin's samples use (ADR 0066): the plugin names them, the site ships the files.

/** The most sample photos one plugin ships: each is three files to copy when the sandbox starts. */
export const PLUGIN_SAMPLE_PHOTOS_MAX = 12;

const FILE = /^[a-z0-9][a-z0-9-]{0,59}$/;

/** `samples.photos`: a file name, a size and an alt text in every locale. A bad one fails the start. */
export function addSamplePhotos(plugin: InstalledPlugin, list: readonly PluginSamplePhoto[]): void {
  if (list.length === 0 || list.length > PLUGIN_SAMPLE_PHOTOS_MAX)
    fail(plugin.id, `sample photos: 1 to ${PLUGIN_SAMPLE_PHOTOS_MAX}`);
  const files = new Set<string>();
  for (const { file, width, height, alt } of list) {
    if (!FILE.test(file) || files.has(file)) fail(plugin.id, `sample photos: bad or repeated file ${file}`);
    files.add(file);
    if (![width, height].every((n) => Number.isInteger(n) && n > 0))
      fail(plugin.id, `sample photo ${file}: a bad size`);
    for (const locale of LocaleSchema.options)
      if (!MediaAltSchema.safeParse({ locale, alt: alt[locale] }).success)
        fail(plugin.id, `sample photo ${file}: a bad or missing ${locale} alt text`);
  }
  plugin.samplePhotos.push(...list);
}
