import type { NodeSite } from "@pagewell/adapter-node";
import { createDeps, createSetupLink } from "@pagewell/core";
import { createPluginRegistry } from "@pagewell/core/plugins";
import { loadProjectConfig } from "./config.js";
import { type Env, siteSettings } from "./env.js";
import { type ServeOptions, serveProject } from "./serve.js";
import type { Out } from "./site.js";

const NO_ASSETS = "Assets are off: page scripts, fonts and sample photos are not served.";

/**
 * `pagewell dev`: the whole site on this computer, always local (`http://localhost:<port>`, no bot
 * check). Prints the addresses and, while there is no owner, a one-time setup link.
 */
export async function dev(dir: string, env: Env, out: Out, options: ServeOptions = {}): Promise<NodeSite> {
  const { config } = await loadProjectConfig(dir);
  const settings = siteSettings(dir, env, { mode: "local", ...(options.port && { port: options.port }) });
  const plugins = createPluginRegistry(config.plugins);
  const site = await serveProject(
    dir,
    settings,
    env,
    options,
    { hostname: "localhost", server: { plugins } },
    `Run: npm run dev -- --port ${settings.port + 1}`,
  );
  const origin = settings.config.adminOrigin;
  out("Pagewell is running.");
  out(`  Site:   ${origin}`);
  out(`  Admin:  ${origin}/admin`);
  out(`  MCP:    ${origin}/mcp`);
  for (const note of settings.notes) out(note);
  if (options.assetsDir === null) out(NO_ASSETS);
  const link = await createSetupLink(createDeps(site.platform, "cli"));
  if (link) {
    out("");
    out("No owner yet. Open this link once to make the owner account (valid 30 minutes):");
    out(`  ${link.url}`);
    out("Lost it? Run: npx pagewell setup-link");
  }
  return site;
}
