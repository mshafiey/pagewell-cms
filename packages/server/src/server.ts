import { assertNoSandbox, registerContentGuard } from "@pagewell/core";
import { checkSampleSlugs, type PluginRegistry } from "@pagewell/core/plugins";
import type { Platform } from "@pagewell/core/ports";
import { SAMPLES } from "@pagewell/samples";
import { type AdminOptions, createAdminApp } from "./admin/app.js";
import type { RequestInfo } from "./env.js";
import { type JobsReport, runJobs } from "./jobs.js";
import { createPublicApp, type PublicOptions } from "./public/app.js";
import { siteOriginOf } from "./public/context.js";

export type ServerOptions = {
  admin?: AdminOptions;
  public?: PublicOptions;
  /** The installed plugins, from `createPluginRegistry(config.plugins)` once at start. */
  plugins?: PluginRegistry;
};

export type PagewellServer = {
  /** One request. The adapter serves the admin SPA (`/admin`) and the static files before this. */
  fetch(request: Request, info: RequestInfo): Promise<Response>;
  /** The background work; the adapter calls it every `JOBS_EVERY_MINUTES`. */
  runJobs(platform: Platform): Promise<JobsReport>;
};

/** The admin side: the API, MCP, OAuth for AI apps, upload and preview links. Everything else is the site. */
const ADMIN_PATH = /^\/(?:api\/admin(?:\/|$)|mcp$|oauth\/|\.well-known\/oauth-|upload\/|preview\/)/;

/**
 * The whole site on one host: the public site at `/`, the admin API at `/api/admin`, MCP at `/mcp`.
 * Both apps are built once here; the platform comes with each request.
 */
export function createServer(options: ServerOptions = {}): PagewellServer {
  // Real content cannot be added while the sample site is on.
  registerContentGuard(assertNoSandbox);
  const plugins = options.plugins ?? [];
  checkSampleSlugs(plugins, SAMPLES);
  // The site, the AI's links and the jobs' messages use one address.
  const siteOrigin = options.public?.siteOrigin ?? options.admin?.siteOrigin;
  const origin = siteOrigin === undefined ? {} : { siteOrigin };
  const admin = createAdminApp({ ...options.admin, ...origin, plugins });
  const site = createPublicApp({ ...options.public, ...origin, plugins });
  return {
    fetch: async (request, info) => {
      const app = ADMIN_PATH.test(new URL(request.url).pathname) ? admin : site;
      return app.fetch(request, info);
    },
    runJobs: (platform) => runJobs(platform, plugins, siteOriginOf(siteOrigin, platform.config)),
  };
}
