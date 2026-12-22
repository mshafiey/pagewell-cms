import { type ExportRows, type PluginState, PluginStateSchema, type Settings } from "@pagewell/schemas";
import type { ContentType, Parser } from "../../plugins/contract.js";
import type { InstalledPlugin, PluginRegistry } from "../../plugins/installed.js";
import type { PluginPostFieldsEntry } from "../../plugins/post-fields.js";
import { type Findings, issueText, quoted, rowName } from "./restore.rows.js";

// What belongs to plugins: checked by the installed plugin's own schemas; skipped with a note without the plugin.

type Data = Record<string, unknown>;

const settingValue = (rows: ExportRows, key: string) => rows.settings.find((row) => row.key === key)?.value;
const idsOf = (value: unknown) => (typeof value === "object" && value !== null ? Object.keys(value) : []);

/** The plugins the old site had and this project does not. */
export function missingPlugins(rows: ExportRows, registry: PluginRegistry): string[] {
  const ids = [
    ...idsOf(settingValue(rows, "plugins")),
    ...idsOf(settingValue(rows, "pluginSettings")),
    ...rows.items.map((row) => row.type.split(":")[0] as string),
    ...rows.post_plugin_fields.map((row) => row.pluginId),
  ];
  return [...new Set(ids)].filter((id) => !registry.some((plugin) => plugin.id === id)).sort();
}

function parse(schema: Parser, value: unknown, name: string, problems: string[]): Data {
  const parsed = schema.safeParse(value);
  if (parsed.success) return parsed.data as Data;
  problems.push(...(parsed.error?.issues ?? []).map((issue) => `${name}: ${issueText(issue)}`));
  return {};
}

/** The data as a save would store it: server-only fields (ADR 0080) stay only when the file has them. */
function itemData(type: ContentType, value: Data, name: string, problems: string[]): Data {
  const data = parse(type.fields, value, name, problems);
  const made = (key: string) => type.serverFields?.includes(key) && !Object.hasOwn(value, key);
  return Object.fromEntries(Object.entries(data).filter(([key]) => !made(key)));
}

function checkItems(rows: ExportRows, registry: PluginRegistry, problems: string[]) {
  const types = new Map(registry.flatMap((plugin) => plugin.contentTypes).map((type) => [type.id, type]));
  for (const row of rows.items) {
    const name = rowName("items", row);
    const type = types.get(row.type);
    if (!type) {
      problems.push(`${name}: the app has no content type ${quoted(row.type)}`);
      continue;
    }
    if ((row.published === null) !== (row.publishedAt === null) || (row.published && row.trashedAt))
      problems.push(`${name}: its live copy, publish date and trash date do not fit together`);
    row.draft = itemData(type, row.draft, name, problems);
    if (row.published) row.published = itemData(type, row.published, `${name}, live copy`, problems);
  }
}

function postFields(entry: PluginPostFieldsEntry, data: Data, name: string, problems: string[]): Data {
  if (!entry.perLocale) return parse(entry.schema, data, name, problems);
  const values = Object.entries(data).map(([locale, value]) => [
    locale,
    parse(entry.schema, value, `${name} (${locale})`, problems),
  ]);
  return Object.fromEntries(values);
}

function checkPostFields(rows: ExportRows, registry: PluginRegistry, problems: string[]) {
  for (const row of rows.post_plugin_fields) {
    const name = `${rowName("post_plugin_fields", row)}, app ${row.pluginId}`;
    const entry = registry.find((plugin) => plugin.id === row.pluginId)?.postFields;
    if (entry) row.data = postFields(entry, row.data, name, problems);
    else problems.push(`${name}: the app has no fields on posts`);
  }
}

/** Takes out what belongs to plugins that are not installed; the notes say what and how much. */
export function skipMissingPlugins(rows: ExportRows, missing: readonly string[], notes: string[]): void {
  for (const id of missing) {
    const ofPlugin = (row: ExportRows["items"][number]) => row.type.startsWith(`${id}:`);
    const count = rows.items.filter(ofPlugin).length;
    const fields = rows.post_plugin_fields.filter((row) => row.pluginId === id).length;
    rows.items = rows.items.filter((row) => !ofPlugin(row));
    rows.post_plugin_fields = rows.post_plugin_fields.filter((row) => row.pluginId !== id);
    notes.push(
      `The app "${id}" is not installed here: skipped its settings, ${count} items and its fields on ${fields} posts`,
    );
  }
}

/** The items and post fields of the installed plugins, on or off. */
export function checkPluginRows(rows: ExportRows, registry: PluginRegistry, problems: string[]): void {
  checkItems(rows, registry, problems);
  checkPostFields(rows, registry, problems);
}

function ownSettings(plugin: InstalledPlugin, value: Data, { problems, notes }: Findings): [string, Data][] {
  if (plugin.settings)
    return [[plugin.id, parse(plugin.settings, value, `Settings of the app ${plugin.id}`, problems)]];
  notes.push(`The app "${plugin.id}" has no settings in this version: its old ones are left out`);
  return [];
}

/** The on/off list and the plugins' own settings, for installed plugins only. */
export function pluginSettingsHere(settings: Settings, registry: PluginRegistry, found: Findings) {
  const state = PluginStateSchema.parse(settings.plugins);
  const plugins: PluginState = {};
  const pluginSettings: Settings["pluginSettings"] = {};
  for (const plugin of registry) {
    const status = Object.hasOwn(state, plugin.id) ? state[plugin.id] : undefined;
    if (status) plugins[plugin.id] = status;
    if (!Object.hasOwn(settings.pluginSettings, plugin.id)) continue;
    const stored = settings.pluginSettings[plugin.id] as Data;
    Object.assign(pluginSettings, Object.fromEntries(ownSettings(plugin, stored, found)));
  }
  return { plugins, pluginSettings };
}
