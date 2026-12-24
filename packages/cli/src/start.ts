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
  for (const address of [config.adminOrigin, config.siteOrigin ?? config.adminOrigin])
    if (!URL.canParse(address) || new URL(address).origin !== address)
      throw new CliError(
        1,
        "PUBLIC_URL and ADMIN_URL must be addresses with no path, like https://example.com.",
      );
  try {
    assertCoreConfig(config);
  } catch (error) {
    throw new CliError(1, `PUBLIC_URL or PAGEWELL_SECRET cannot be used: ${(error as Error).message}.`);
  }
}

const PROXY_HEADER = "PAGEWELL_PROXY_HEADER";
const PROXY_HELP = `${PROXY_HEADER} is the header your reverse proxy sets to the visitor's address, like x-forwarded-for, or none when visitors connect directly.`;
/** The characters HTTP allows in a header name. */
const HEADER_NAME = /^[\w!#$%&'*+.^`|~-]+$/;

/** All that `start` needs, or an error that names every missing setting. */
function requireSettings(env: Env): void {
  const missing = missingSettings(env);
  if (missing.length === 0) return;
  const lines = [`Missing ${missing.join(", ")}. Set them on the host: start does not read .env.`];
  if (missing.includes(PROXY_HEADER)) lines.push(PROXY_HELP);
  throw new CliError(1, lines.join("\n"));
}

/**
 * The header with the visitor's address; undefined for `none`. There is no default: behind a proxy
 * without it, every visitor has one address, and a stranger's wrong passwords lock the owner out.
 */
function proxyHeaderOf(value: string): string | undefined {
  if (value.toLowerCase() === "none") return undefined;
  if (!HEADER_NAME.test(value)) throw new CliError(1, `Not a header name. ${PROXY_HELP}`);
  return value;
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
  requireSettings(env);
  const settings = siteSettings(dir, env, {
    mode: "production",
    ...(options.port && { port: options.port }),
  });
  checkConfig(settings.config);
  const value = (name: string) => env[name]?.trim() ?? "";
  const proxyHeader = proxyHeaderOf(value(PROXY_HEADER));
  const site = await serveProject(
    dir,
    settings,
    env,
    options,
    {
      hostname: value("HOST") || "127.0.0.1",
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
  out(
    `Pagewell is running for ${settings.config.siteOrigin ?? settings.config.adminOrigin}. It listens on ${site.url}`,
  );
  if (!(await hasActiveOwner(createDeps(site.platform, "cli")))) {
    out("No owner yet. In a terminal of this host, run: NODE_ENV=production npx pagewell setup-link");
    out("Give it the same settings as start: with another data folder it makes a second, empty database.");
  }
  return site;
}
