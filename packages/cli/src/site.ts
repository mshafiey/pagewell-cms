import { createNodePlatform, type NodePlatform } from "@pagewell/adapter-node";
import { createDeps, type Deps } from "@pagewell/core";
import { createPluginRegistry, migratePlugins, type PluginRegistry } from "@pagewell/core/plugins";
import type { Captcha } from "@pagewell/core/ports";
import { loadProjectConfig } from "./config.js";
import { type Env, siteSettings } from "./env.js";

export type Out = (line: string) => void;

/** An open site for a one-off command: ports, plugins and services' deps. Call `close()` after. */
export type OpenSite = {
  platform: NodePlatform;
  plugins: PluginRegistry;
  deps: Deps;
  dataDir: string;
  /** Plugin migrations applied while opening, by plugin id. */
  applied: Record<string, string[]>;
  close(): Promise<void>;
};

// A one-off command serves no request, so no bot check is ever asked; refuse any to be safe.
const noRequests: Captcha = { verify: async () => false };

/** Opens the project's database for a command: core and plugin migrations run first. */
export async function openSite(dir: string, env: Env, out: Out): Promise<OpenSite> {
  const { config } = await loadProjectConfig(dir);
  const settings = siteSettings(dir, env);
  for (const note of settings.notes) out(note);
  const plugins = createPluginRegistry(config.plugins);
  const platform = await createNodePlatform(settings.config, {
    dataDir: settings.dataDir,
    captcha: noRequests,
  });
  try {
    const applied = await migratePlugins(platform.db, plugins);
    return {
      platform,
      plugins,
      deps: createDeps(platform, "cli"),
      dataDir: settings.dataDir,
      applied,
      async close() {
        await platform.background.drain();
        platform.close();
      },
    };
  } catch (error) {
    platform.close();
    throw error;
  }
}
