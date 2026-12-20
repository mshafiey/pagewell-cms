import type { PluginDefinition } from "@pagewell/core/plugins";

/** Where the site runs. Only Node for now; Cloudflare comes with its adapter. */
export const PLATFORMS = ["node"] as const;
export type ProjectPlatform = (typeof PLATFORMS)[number];

/** `pagewell.config.ts`: where the site runs and its plugins. Never a secret: those come from the environment. */
export type ProjectConfig = {
  platform: ProjectPlatform;
  /** The installed plugins. Each one is off until the owner turns it on in the admin. */
  plugins?: readonly PluginDefinition[];
};

/** Types the project config; the `pagewell` command checks it when it loads the file. */
export function defineConfig(config: ProjectConfig): ProjectConfig {
  return config;
}
