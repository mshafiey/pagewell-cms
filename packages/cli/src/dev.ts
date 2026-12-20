import { existsSync } from "node:fs";
import { join } from "node:path";
import { type NodeSite, startNode } from "@pagewell/adapter-node";
import { ASSETS_DIR } from "@pagewell/assets";
import { createDeps, createSetupLink } from "@pagewell/core";
import { createPluginRegistry } from "@pagewell/core/plugins";
import { CliError, loadProjectConfig } from "./config.js";
import { type Env, siteSettings } from "./env.js";
import type { Out } from "./site.js";

export type DevOptions = {
  port?: string;
  /** The built admin app's folder; `null` turns it off. Default: the installed `@pagewell/admin`. */
  adminDir?: string | null;
  /**
   * The site's shipped files (`ui.js`, `forms.js`, `fonts/`, `samples/`); `null` turns them off.
   * Default: the project's `assets` folder when it exists, else the installed `@pagewell/assets`.
   */
  assetsDir?: string | null;
};

/** The assets folder to serve, or none. */
export function assetsDirOf(dir: string, option: string | null | undefined): string | undefined {
  if (option !== undefined) return option ?? undefined;
  const folder = join(dir, "assets");
  return existsSync(folder) ? folder : ASSETS_DIR;
}

const NO_ASSETS = "Assets are off: page scripts, fonts and sample photos are not served.";

async function listen(start: () => Promise<NodeSite>, port: number): Promise<NodeSite> {
  try {
    return await start();
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== "EADDRINUSE") throw error;
    throw new CliError(1, `Port ${port} is in use. Run: npm run dev -- --port ${port + 1}`);
  }
}

/**
 * `pagewell dev`: the whole site on this computer, always local (`http://localhost:<port>`, no bot
 * check). Prints the addresses and, while there is no owner, a one-time setup link.
 */
export async function dev(dir: string, env: Env, out: Out, options: DevOptions = {}): Promise<NodeSite> {
  const { config } = await loadProjectConfig(dir);
  const settings = siteSettings(dir, env, { local: true, ...(options.port && { port: options.port }) });
  const plugins = createPluginRegistry(config.plugins);
  const assetsDir = assetsDirOf(dir, options.assetsDir);
  const site = await listen(
    () =>
      startNode(settings.config, {
        dataDir: settings.dataDir,
        port: settings.port,
        hostname: "localhost",
        ...(assetsDir && { assetsDir }),
        server: { plugins },
        ...(options.adminDir !== undefined && { adminDir: options.adminDir }),
      }),
    settings.port,
  );
  const origin = settings.config.adminOrigin;
  out("Pagewell is running.");
  out(`  Site:   ${origin}`);
  out(`  Admin:  ${origin}/admin`);
  out(`  MCP:    ${origin}/mcp`);
  for (const note of settings.notes) out(note);
  if (!assetsDir) out(NO_ASSETS);
  const link = await createSetupLink(createDeps(site.platform, "cli"));
  if (link) {
    out("");
    out("No owner yet. Open this link once to make the owner account (valid 30 minutes):");
    out(`  ${link.url}`);
    out("Lost it? Run: npx pagewell setup-link");
  }
  return site;
}
