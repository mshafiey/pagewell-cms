import {
  type PluginState,
  type Settings,
  SettingsSchema,
  type UpdateSettingsInput,
  UpdateSettingsInputSchema,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import { runBatch } from "../../db/db.js";
import type { SecretFreeDeps } from "../../deps.js";
import { AppError, type FieldErrors } from "../../errors.js";
import { isPluginOn, mayHavePlugin } from "../../plugins/state.js";
import { insertAuditRow } from "../audit/audit.repo.js";
import { auditRow } from "../audit/audit.service.js";
import { emitSiteChanged, requireHumanPermission } from "../site-changed.js";
import {
  loadAllStoredSettings,
  loadStoredSettings,
  onlyAllowedPlugins,
  type SettingsSnapshot,
} from "./settings.load.js";
import { upsertSettingsStatement } from "./settings.repo.js";

/** Cache key. The value is a `SettingsSnapshot`; `version` changes with every saved change. */
export const SETTINGS_CACHE_KEY = "settings:v1";

/** The entry expires, so a failed or out-of-order cache write cannot serve old settings for long. */
const CACHE_TTL_SECONDS = 3600;

async function readCache(deps: SecretFreeDeps): Promise<SettingsSnapshot | null> {
  try {
    const raw = await deps.kv.get(SETTINGS_CACHE_KEY);
    if (!raw) return null;
    const cached = JSON.parse(raw) as { version?: unknown; settings?: unknown };
    const settings = SettingsSchema.safeParse(cached.settings);
    if (!settings.success || typeof cached.version !== "string") return null;
    return {
      version: cached.version,
      settings: onlyAllowedPlugins(settings.data, deps.config.allowedPlugins),
    };
  } catch {
    deps.log.warn("settings.cache_unreadable");
    return null;
  }
}

/**
 * Settings for signed-in users and plugins: the cache first (no query), the database on a miss.
 * Reads never write the cache; only a change fills it, so traffic cannot use up a store's
 * daily write limit.
 */
export async function getSettings(deps: SecretFreeDeps): Promise<SettingsSnapshot> {
  return (await readCache(deps)) ?? (await loadStoredSettings(deps));
}

export async function cacheSettings(deps: SecretFreeDeps, snapshot: SettingsSnapshot): Promise<void> {
  try {
    await deps.kv.put(SETTINGS_CACHE_KEY, JSON.stringify(snapshot), { expirationTtl: CACHE_TTL_SECONDS });
  } catch (error) {
    // The database is the truth; the old entry is served until it expires.
    deps.log.error("settings.cache_write_failed", { error: String(error) });
  }
}

/** People only (ADR 0007). The plugin on/off list also needs `plugins:manage`. */
function requireRights(actor: Actor, keys: readonly string[]): void {
  requireHumanPermission(actor, "settings:manage");
  if (keys.includes("plugins")) requireHumanPermission(actor, "plugins:manage");
}

/** The stored states of the plugins the operator took away: a caller never sees them, so a save keeps them. */
function hiddenPlugins(deps: SecretFreeDeps, stored: PluginState): PluginState {
  const hidden = Object.entries(stored).filter(([id]) => !mayHavePlugin(deps.config.allowedPlugins, id));
  return Object.fromEntries(hidden);
}

/** Turning a plugin on needs the operator's yes. Turning it off, or leaving it, always works. */
function refusePluginsNotAllowed(deps: SecretFreeDeps, before: PluginState, after: PluginState): void {
  for (const id of Object.keys(after)) {
    const turnedOn = isPluginOn(after, id) && !isPluginOn(before, id);
    if (turnedOn && !mayHavePlugin(deps.config.allowedPlugins, id)) {
      throw new AppError("forbidden", "This plugin is not available on this site");
    }
  }
}

type Issue = { path: readonly PropertyKey[]; message: string };

function invalid(issues: readonly Issue[]): AppError {
  const fields: FieldErrors = {};
  for (const issue of issues) {
    const path = issue.path.map(String).join(".") || "settings";
    fields[path] = [...(fields[path] ?? []), issue.message];
  }
  return new AppError("validation", "Invalid settings", fields);
}

/**
 * Saves only the keys that differ, with the audit row, in one batch; then replaces the cache.
 * Nothing changed: no write, no audit row, no hook. A change runs three statements (one read,
 * one batch of two); no change runs one.
 */
export async function updateSettings(
  deps: SecretFreeDeps,
  actor: Actor,
  input: UpdateSettingsInput,
): Promise<SettingsSnapshot> {
  requireRights(
    actor,
    Object.keys(input).filter((k) => input[k as keyof UpdateSettingsInput] !== undefined),
  );
  // Checked here too, so a caller that skipped the route schema cannot store an unknown key.
  const parsedInput = UpdateSettingsInputSchema.safeParse(input);
  if (!parsedInput.success) throw invalid(parsedInput.error.issues);
  const requested = Object.entries(parsedInput.data).filter(([, v]) => v !== undefined);
  const stored = await loadAllStoredSettings(deps);
  const current = { ...stored, settings: onlyAllowedPlugins(stored.settings, deps.config.allowedPlugins) };
  const changed = requested.filter(
    ([k, v]) => JSON.stringify(v) !== JSON.stringify(current.settings[k as keyof Settings]),
  );
  if (changed.length === 0) return current;
  const { plugins } = parsedInput.data;
  if (plugins) refusePluginsNotAllowed(deps, current.settings.plugins, plugins);

  const merged = SettingsSchema.safeParse({
    ...stored.settings,
    ...Object.fromEntries(changed),
    ...(plugins && { plugins: { ...hiddenPlugins(deps, stored.settings.plugins), ...plugins } }),
  });
  if (!merged.success) throw invalid(merged.error.issues);
  const next = merged.data;
  const now = deps.clock.now();
  // Store the parsed values (trimmed, normalized), never the raw input.
  const entries = changed.map(([k]): [string, unknown] => [k, next[k as keyof Settings]]);
  const keys = changed.map(([k]) => k);
  await runBatch(deps.db, [
    upsertSettingsStatement(deps.db, entries, now, actor.userId),
    insertAuditRow(
      deps.db,
      auditRow(deps, actor, { action: "settings.update", targetType: "settings", meta: { keys } }),
    ),
  ]);
  const snapshot = { version: now, settings: onlyAllowedPlugins(next, deps.config.allowedPlugins) };
  await cacheSettings(deps, snapshot);
  await emitSiteChanged(deps, "settings", actor);
  return snapshot;
}

/**
 * Turns one plugin on or off, from the stored list, so an old cache never undoes a change of another
 * plugin. Already so (also `trial` or `licensed` for on): the state stays and only the cache is renewed.
 */
export async function setPluginOn(
  deps: SecretFreeDeps,
  actor: Actor,
  id: string,
  on: boolean,
): Promise<SettingsSnapshot> {
  requireRights(actor, ["plugins"]);
  const current = await loadStoredSettings(deps);
  const { plugins } = current.settings;
  if (isPluginOn(plugins, id) === on) {
    await cacheSettings(deps, current);
    return current;
  }
  return updateSettings(deps, actor, { plugins: { ...plugins, [id]: on ? "on" : "off" } });
}
