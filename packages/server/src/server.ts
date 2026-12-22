import { assertNoSandbox, registerContentGuard } from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import type { Platform } from "@pagewell/core/ports";
import { type AdminOptions, createAdminApp } from "./admin/app.js";
import type { RequestInfo } from "./env.js";
import { type JobsReport, runJobs } from "./jobs.js";
import { createPublicApp, type PublicOptions } from "./public/app.js";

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
  const admin = createAdminApp({ ...options.admin, plugins });
  // Links the AI gives and links on the site use one address.
  const siteOrigin = options.admin?.siteOrigin ?? undefined;
  const site = createPublicApp({ ...(siteOrigin && { siteOrigin }), ...options.public, plugins });
  return {
    fetch: async (request, info) => {
      const app = ADMIN_PATH.test(new URL(request.url).pathname) ? admin : site;
      return app.fetch(request, info);
    },
    // Like the public app: without a site address of its own, the site is on the admin's host.
    runJobs: (platform) =>
      runJobs(platform, plugins, options.public?.siteOrigin ?? siteOrigin ?? platform.config.adminOrigin),
  };
}
