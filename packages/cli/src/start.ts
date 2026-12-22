import type { NodeSite } from "@pagewell/adapter-node";
import { createDeps, hasActiveOwner } from "@pagewell/core";
import { createPluginRegistry } from "@pagewell/core/plugins";
import { assertCoreConfig, type CoreConfig } from "@pagewell/core/ports";
import { TURNSTILE_ORIGIN, turnstileCaptcha } from "@pagewell/server";
import { CliError, loadProjectConfig } from "./config.js";
import { type Env, missingSettings, siteSettings } from "./env.js";
import { type ServeOptions, serveProject } from "./serve.js";
import type { Out } from "./site.js";

/** Refuses settings a public site cannot run with. The messages name a setting, never its value. */
function checkConfig(config: CoreConfig): void {
  const { adminOrigin } = config;
  if (!URL.canParse(adminOrigin) || new URL(adminOrigin).origin !== adminOrigin) {
    throw new CliError(1, "PUBLIC_URL must be an address with no path, like https://example.com.");
  }
  try {
    assertCoreConfig(config);
  } catch (error) {
    throw new CliError(1, `PUBLIC_URL or PAGEWELL_SECRET cannot be used: ${(error as Error).message}.`);
  }
}

/**
 * `pagewell start`: the site on a host, always in production mode. `env` is the environment of the
 * process alone, never the project's `.env`, which holds a secret of the developer's computer. Pending
 * migrations are applied before it listens. The output goes to the host's logs, so it holds no setup link.
 */
export async function start(dir: string, env: Env, out: Out, options: ServeOptions = {}): Promise<NodeSite> {
  const { config } = await loadProjectConfig(dir);
  if (config.platform !== "node") {
    throw new CliError(1, `start is for platform "node"; this project runs on "${config.platform}".`);
  }
  const missing = missingSettings(env);
  if (missing.length > 0) {
    throw new CliError(1, `Missing ${missing.join(", ")}. Set them on the host: start does not read .env.`);
  }
  const settings = siteSettings(dir, env, {
    mode: "production",
    ...(options.port && { port: options.port }),
  });
  checkConfig(settings.config);
  const value = (name: string) => env[name]?.trim() ?? "";
  const proxyHeader = value("PAGEWELL_PROXY_HEADER");
  const site = await serveProject(
    dir,
    settings,
    options,
    {
      captcha: turnstileCaptcha({
        siteKey: value("TURNSTILE_SITE_KEY"),
        secretKey: value("TURNSTILE_SECRET_KEY"),
      }),
      ...(proxyHeader && { proxyHeader }),
      server: {
        plugins: createPluginRegistry(config.plugins),
        public: { captchaHosts: [TURNSTILE_ORIGIN] },
      },
    },
    "Set PORT to a free one.",
  );
  out(`Pagewell is running for ${settings.config.adminOrigin} on port ${settings.port}.`);
  if (!(await hasActiveOwner(createDeps(site.platform, "cli")))) {
    out("No owner yet. In a terminal of this host, run: NODE_ENV=production npx pagewell setup-link");
  }
  return site;
}
