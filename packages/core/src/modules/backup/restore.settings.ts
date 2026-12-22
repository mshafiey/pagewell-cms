import { type ExportRows, SettingsSchema } from "@pagewell/schemas";
import type { PluginRegistry } from "../../plugins/installed.js";
import { SANDBOX_KEY } from "../sandbox/sandbox.repo.js";
import { SEARCH_STATE_KEYS } from "../search/search.repo.js";
import { DEFAULT_SETTINGS } from "../settings/settings.defaults.js";
import { pluginSettingsHere } from "./restore.plugins.js";
import { type Findings, issueText, quoted } from "./restore.rows.js";

const KEYS = Object.keys(SettingsSchema.shape);

/**
 * The settings with the values as a save stores them. The state of the search job stays out: the index is built
 * again here. A key this version does not know is a problem, never dropped in silence.
 */
export function checkSettings(rows: ExportRows, registry: PluginRegistry, found: Findings): void {
  if (rows.settings.some((row) => row.key === SANDBOX_KEY)) {
    found.problems.push("The file is of a site that shows sample content: there is nothing to restore");
    return;
  }
  const own = rows.settings.filter((row) => !SEARCH_STATE_KEYS.includes(row.key));
  for (const { key } of own.filter((row) => !KEYS.includes(row.key)))
    found.problems.push(`Setting ${quoted(key)}: this version does not know it`);
  const stored = Object.fromEntries(own.map((row) => [row.key, row.value]));
  const parsed = SettingsSchema.safeParse({ ...DEFAULT_SETTINGS, ...stored });
  if (!parsed.success) {
    found.problems.push(...parsed.error.issues.map((issue) => `Setting ${issueText(issue)}`));
    return;
  }
  const values: Record<string, unknown> = {
    ...parsed.data,
    ...pluginSettingsHere(parsed.data, registry, found),
  };
  rows.settings = own.map((row) => ({ ...row, value: values[row.key] }));
}
