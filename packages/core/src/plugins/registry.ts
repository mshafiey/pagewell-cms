import { PluginAboutSchema, PluginManifestSchema } from "@pagewell/schemas";
import { registerPluginBlocks } from "../blocks/plugin-blocks.js";
import { registerPluginPageBases } from "../modules/slugs.js";
import { registerPermissions } from "../permissions/permissions.js";
import { CORE_PERMISSIONS } from "../permissions/roles.js";
import { registerInstalledApp } from "./apps.js";
import { context, fail, pluginPrefix } from "./context.js";
import type { PluginDefinition } from "./contract.js";
import { checkCounters } from "./counters.js";
import { registerPluginThemes } from "./design.js";
import { registerPluginHead } from "./head.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";
import { checkPageBases, itemPages } from "./item-pages.js";
import { checkPluginMigrations } from "./migrations.js";
import { registerPluginPostFields } from "./post-fields.js";
import { checkSampleContent } from "./sample-content.js";
import { checkPluginSettings, settingsRoutes } from "./settings.js";
import { registerPluginStructuredData } from "./structured-data.js";
import { CORE_VERSION, satisfiesCaret } from "./version.js";
import { registerPluginWords } from "./words.js";

/** Runs `setup` once and keeps what it registered. After that the context is closed. */
function install(def: PluginDefinition): InstalledPlugin {
  const { id, version, requires, plan, settings, about } = def;
  const plugin: InstalledPlugin = {
    ...{ id, version, requires, plan, about, migrations: def.migrations ?? [] },
    ...(settings && { settings }),
    settingsFields: settings ? [...(def.settingsFields ?? [])] : [],
    hooks: [],
    adminRoutes: [],
    publicRoutes: [],
    publicForms: [],
    contentTypes: [],
    blocks: [],
    themes: [],
    jobs: [],
    mcpTools: [],
    guides: [],
    adminPages: [],
    counters: [],
    screens: [],
    inboxes: [],
    samples: [],
    samplePages: [],
    samplePhotos: [],
    sampleCategories: [],
    sampleTags: [],
    samplePosts: [],
  };
  const permissions = new Set<string>([...CORE_PERMISSIONS, ...def.permissions.map((p) => p.permission)]);
  const seen = new Set<string>();
  let open = true;
  const claim = (key?: string) => {
    if (!open) fail(id, "register only inside setup()");
    if (key && seen.has(key)) fail(id, `registered twice: ${key}`);
    if (key) seen.add(key);
  };
  // Core's settings routes are claimed first, so a plugin route on the same path is refused.
  const ownRoutes = settingsRoutes(plugin);
  for (const route of ownRoutes) claim(`admin route ${route.method} ${route.path}`);
  const known = (permission: string) => {
    if (!permissions.has(permission)) fail(id, `unknown permission: ${permission}`);
  };
  def.setup(context({ plugin, claim, known }));
  open = false;
  checkCounters(plugin);
  // First in the list: the first matching route wins, so a plugin `/:id` route cannot shadow `/settings`.
  plugin.adminRoutes.unshift(...ownRoutes);
  return plugin;
}

function checkManifest(def: PluginDefinition, prefixes: readonly string[], coreVersion: string): string {
  if (!PluginManifestSchema.safeParse(def).success) fail(String(def.id), "invalid manifest");
  if (!PluginAboutSchema.safeParse(def.about).success) fail(def.id, "invalid about (name, what, adds, icon)");
  const prefix = pluginPrefix(def.id);
  // The same id twice, or `news` next to `news-x`: both could own `news_x_*` permissions, tables and tools.
  const clash = prefixes.find((p) => `${p}_`.startsWith(`${prefix}_`) || `${prefix}_`.startsWith(`${p}_`));
  if (clash) fail(def.id, `name clashes with installed plugin prefix ${clash}`);
  if (!satisfiesCaret(coreVersion, def.requires))
    fail(def.id, `needs core ${def.requires}, this is ${coreVersion}`);
  for (const { permission } of def.permissions) {
    const resource = permission.split(":")[0] ?? "";
    if (resource !== prefix && !resource.startsWith(`${prefix}_`)) {
      fail(def.id, `permission must start with ${prefix}: ${permission}`);
    }
  }
  checkPluginMigrations(def.id, def.migrations ?? []);
  checkPluginSettings(def);
  return prefix;
}

/**
 * Checks and installs the plugins of the app's config, in config order. Call once at start: it adds
 * the plugins' permissions to the global list, so a bad plugin fails the start (and CI), never a
 * request. Installing is not enabling: a plugin stays off until an owner turns it on.
 */
export function createPluginRegistry(
  definitions: readonly PluginDefinition[],
  coreVersion = CORE_VERSION,
): PluginRegistry {
  const prefixes: string[] = [];
  const registry: InstalledPlugin[] = [];
  for (const def of definitions) {
    prefixes.push(checkManifest(def, prefixes, coreVersion));
    registerPermissions(def.permissions);
    const plugin = install(def);
    // Before anything is kept for the process: a clash fails the start with nothing half-registered.
    checkPageBases([...registry, plugin]);
    registerPluginPageBases(itemPages([plugin]).map((e) => ({ base: e.page.base, label: e.type.label })));
    registerPluginBlocks(plugin.blocks);
    checkSampleContent([...registry, plugin]);
    registerPluginHead(plugin);
    registerPluginStructuredData(plugin);
    registerPluginPostFields(plugin);
    registerPluginWords(plugin);
    registerPluginThemes(plugin);
    registerInstalledApp(plugin);
    registry.push(plugin);
  }
  return registry;
}
