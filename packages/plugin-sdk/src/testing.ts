// `@pagewell/plugin-sdk/testing`: run a plugin against a real core in a test, with no server. Needs Node
// (an in-memory `node:sqlite` database); not for production code.
import type { Actor } from "@pagewell/core";
import { getSettings, updateSettings } from "@pagewell/core";
import { users } from "@pagewell/core/db";
import {
  checkSampleSlugs,
  createPluginRegistry,
  findPlugin,
  type InstalledPlugin,
  matchRoute,
  migratePlugins,
  type PluginDefinition,
  type PluginRegistry,
  pluginHeadTags,
} from "@pagewell/core/plugins";
import { createTestDeps, type TestDeps } from "@pagewell/core/testing";
import { SAMPLES } from "@pagewell/samples";
import type { HeadTag, Role } from "@pagewell/schemas";

export { checkSeo, SEO_DESCRIPTION_MAX, SEO_TITLE_MAX } from "./seo-check.js";

/** The id of the test person every helper acts as. */
export const TEST_USER = "01JT0000000000000000000001";

/** A signed-in person with this role. */
export const personAs = (role: Role): Actor => ({ type: "user", userId: TEST_USER, role });
/** An AI client acting for a person with this role: drafts only. */
export const aiAs = (role: Role = "editor"): Actor => ({
  type: "ai",
  userId: TEST_USER,
  role,
  clientId: "test",
});

type AdminCall = { actor: Actor; body?: unknown; query?: Record<string, string> };

export type PluginTest = TestDeps & {
  registry: PluginRegistry;
  plugin: InstalledPlugin;
  /** Turns the plugin on, as an owner does on the Apps screen. A new plugin is off. */
  turnOn(): Promise<void>;
  /** Calls an admin route by method and path below `/api/admin/plugins/<id>`, with every guard. */
  admin(method: string, path: string, call: AdminCall): Promise<unknown>;
  /** Calls a public route by path below `/api/public/plugins/<id>`, as a visitor; `null` is a 404. */
  visit(path: string, query?: Record<string, string>): Promise<unknown>;
  /** Runs one of the plugin's jobs by its name, as the jobs runner does (an off plugin's job answers "off"). */
  job(name: string): Promise<unknown>;
  /**
   * Sends a visitor form (`forms.public`) through the core guards, as a visitor at `ip` who solved
   * the captcha. The server adds the body size cap and the Origin check.
   */
  send(form: string, body: unknown, ip?: string, files?: readonly ArrayBuffer[]): Promise<void>;
  /** The <head> tags live pages get now, from every plugin that is on (checked against the allow-list). */
  headTags(): Promise<HeadTag[]>;
  /** Calls an MCP tool by the name clients see (`<prefix>_<name>`). */
  tool(name: string, input: unknown, actor?: Actor): Promise<unknown>;
};

// Permissions are registered once per process, so each definition is installed once and reused.
const installed = new WeakMap<PluginDefinition, PluginRegistry>();
function install(definition: PluginDefinition): PluginRegistry {
  const known = installed.get(definition);
  if (known) return known;
  const registry = createPluginRegistry([definition]);
  checkSampleSlugs(registry, SAMPLES);
  installed.set(definition, registry);
  return registry;
}

const missing = (what: string): never => {
  throw new Error(`No such ${what}`);
};

/**
 * Installs the plugin (the same start checks as a real app; once per test file), applies the core and plugin migrations
 * to a fresh database, and gives helpers that call its routes and tools through the core guards.
 */
export async function testPlugin(definition: PluginDefinition): Promise<PluginTest> {
  const registry = install(definition);
  const plugin = findPlugin(registry, definition.id) ?? missing("plugin");
  const t = await createTestDeps();
  await migratePlugins(t.deps.db, registry);
  // The test person exists, so core content (a post draft) can name its author.
  await t.deps.db
    .insert(users)
    .values({ id: TEST_USER, username: "tester", displayName: "Tester", createdAt: t.clock.now() });
  const owner = personAs("owner");
  return {
    ...t,
    registry,
    plugin,
    async turnOn() {
      await updateSettings(t.deps, owner, { plugins: { [plugin.id]: "on" } });
    },
    async admin(method, path, { actor, body, query }) {
      const found = matchRoute(plugin.adminRoutes, method, path) ?? missing(`admin route ${method} ${path}`);
      const search = new URLSearchParams(query);
      return found.route.run({ body, params: found.params, query: search, deps: t.deps, actor });
    },
    async visit(path, query = {}) {
      const found = matchRoute(plugin.publicRoutes, "GET", path) ?? missing(`public route ${path}`);
      // A visitor's request gets the public deps: no hooks, storage or cache.
      const { db, clock, ids, config, log } = t.deps;
      const deps = { db, clock, ids, config, log };
      return found.route.run({ params: found.params, query: new URLSearchParams(query), deps });
    },
    async job(name) {
      const job = plugin.jobs.find((j) => j.name === `${plugin.id}: ${name}`) ?? missing(`job ${name}`);
      return job.run(t.deps);
    },
    async send(name, body, ip = "198.51.100.1", files = []) {
      const form = plugin.publicForms.find((f) => f.name === name) ?? missing(`form ${name}`);
      const { db, clock, ids, config, log } = t.deps;
      await form.submit({
        readBody: async () => ({ json: body, files }),
        deps: { db, clock, ids, config, log },
        storage: t.storage,
        human: async () => ({ ip }),
      });
    },
    async headTags() {
      return pluginHeadTags((await getSettings(t.deps)).settings);
    },
    async tool(name, input, actor = aiAs()) {
      const tool = plugin.mcpTools.find((x) => x.name === name) ?? missing(`tool ${name}`);
      return tool.handler(input, { deps: t.deps, actor });
    },
  };
}
