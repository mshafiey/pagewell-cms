import { type Settings, SettingsSchema } from "@pagewell/schemas";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { DEFAULT_SETTINGS } from "./settings.defaults.js";
import { loadSettingRows } from "./settings.repo.js";

// Read only: no hooks, no audit, no cache write. The public read side can use this file.

/** `version`: the time of the last change, or `default` on a site that never saved settings. */
export type SettingsSnapshot = { version: string; settings: Settings };

/** Straight from the database, as `loadAllStoredSettings`, with only the plugins the operator allows. */
export async function loadStoredSettings(
  deps: Pick<SecretFreeDeps, "db" | "log" | "config">,
): Promise<SettingsSnapshot> {
  const { version, settings } = await loadAllStoredSettings(deps);
  return { version, settings: onlyAllowedPlugins(settings, deps.config.allowedPlugins) };
}

/**
 * The defaults with the stored rows on top, also the plugins the operator took away: only for a save
 * that must keep them. One query. A stored value that no longer fits the schema is a server fault, not
 * the visitor's.
 */
export async function loadAllStoredSettings(
  deps: Pick<SecretFreeDeps, "db" | "log">,
): Promise<SettingsSnapshot> {
  const rows = await loadSettingRows(deps.db);
  const merged = { ...DEFAULT_SETTINGS, ...Object.fromEntries(rows.map((r) => [r.key, r.value])) };
  const parsed = SettingsSchema.safeParse(merged);
  if (!parsed.success) {
    deps.log.error("settings.invalid_stored", { issues: parsed.error.issues.length });
    throw new AppError("internal", "Stored settings are invalid");
  }
  const version = rows
    .map((r) => r.updatedAt)
    .sort()
    .at(-1);
  return { version: version ?? "default", settings: parsed.data };
}

/**
 * The operator's list wins over what is stored: a plugin not on it is left out, and a plugin
 * that is not listed is off. So a plugin taken away stops at once, on the site and in the admin.
 * No list: nothing is left out.
 */
export function onlyAllowedPlugins(settings: Settings, allowed: readonly string[] | undefined): Settings {
  if (allowed === undefined) return settings;
  const plugins = Object.fromEntries(Object.entries(settings.plugins).filter(([id]) => allowed.includes(id)));
  return { ...settings, plugins };
}
