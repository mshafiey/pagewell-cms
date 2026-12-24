import type { IncomingHttpHeaders } from "node:http";
import type { AddressInfo } from "node:net";
import { isIP } from "node:net";
import { type Http2Bindings, type HttpBindings, type ServerType, serve } from "@hono/node-server";
import { createLogger } from "@pagewell/core";
import { migratePlugins } from "@pagewell/core/plugins";
import type { CoreConfig } from "@pagewell/core/ports";
import {
  createServer,
  JOBS_EVERY_MINUTES,
  type PagewellServer,
  type ServerOptions,
  serveStatic,
} from "@pagewell/server";
import { installedAdminDir } from "./admin.js";
import { diskAssets } from "./assets.js";
import { createNodePlatform, type NodePlatform, type NodePlatformOptions } from "./platform.js";

export type NodeOptions = NodePlatformOptions & {
  /** Port to listen on; 0 picks a free one. Default 3000. */
  port?: number;
  /** Address to listen on. Default: every address of the machine. */
  hostname?: string;
  /** The public site's origin when it differs from the admin's (two host names). */
  siteOrigin?: string;
  /**
   * Behind a reverse proxy: the header it sets to the caller's address (`x-forwarded-for`). Its last
   * entry is used. Never set it without such a proxy: callers could then choose their own address.
   */
  proxyHeader?: string;
  /** `"external"`: no timer; an outside scheduler runs the jobs. Default `"timer"`. */
  scheduler?: "timer" | "external";
  /**
   * The built admin app's folder. Default: the `dist` folder of the installed `@pagewell/admin`;
   * `null` turns the admin app off (`/admin` then shows a short note; the admin API still answers).
   */
  adminDir?: string | null;
  /**
   * Server options: the installed plugins, extra MCP tools and guides. The admin page too lets in the
   * scripts and frames of `public.captchaHosts`, for the bot check on sign-in.
   */
  server?: ServerOptions;
};

export type NodeSite = {
  /** The address it listens on, like `http://127.0.0.1:3000`. */
  url: string;
  platform: NodePlatform;
  server: PagewellServer;
  /**
   * Stops the timer and the HTTP server, waits for background work, closes the database. A connection
   * still open after 5 seconds is cut off, so one slow client cannot keep the site from stopping.
   */
  close(): Promise<void>;
};

const MAPPED_IPV4 = /^::ffff:(\d+\.\d+\.\d+\.\d+)$/;

/** The caller's address: the socket's, or the trusted proxy's header. Undefined when not known. */
export function clientIpOf(
  incoming: { socket: { remoteAddress?: string | undefined }; headers: IncomingHttpHeaders },
  proxyHeader?: string,
): string | undefined {
  const raw = proxyHeader
    ? String(incoming.headers[proxyHeader.toLowerCase()] ?? "")
        .split(",")
        .at(-1)
        ?.trim()
    : incoming.socket.remoteAddress;
  const ip = raw?.replace(MAPPED_IPV4, "$1");
  return ip && isIP(ip) ? ip : undefined;
}

function startJobs(server: PagewellServer, platform: NodePlatform): () => void {
  let running = false;
  const timer = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await server.runJobs(platform);
    } catch (error) {
      createLogger("jobs", platform.log).error("jobs run failed", { error });
    } finally {
      running = false;
    }
  }, JOBS_EVERY_MINUTES * 60_000);
  timer.unref();
  return () => clearInterval(timer);
}

/** How long a request may still run after `close()` was called. */
const CLOSE_GRACE_MS = 5000;

function closeHttp(http: ServerType): Promise<void> {
  return new Promise((resolve) => {
    const force = setTimeout(
      () => "closeAllConnections" in http && http.closeAllConnections(),
      CLOSE_GRACE_MS,
    );
    http.close(() => {
      clearTimeout(force);
      resolve();
    });
  });
}

/**
 * Runs a Pagewell site on Node: opens `<dataDir>/pagewell.db`, applies pending migrations, builds the
 * ports, starts the jobs timer and serves the site, `/admin`, the admin API and MCP on one port.
 */
export async function startNode(config: CoreConfig, options: NodeOptions): Promise<NodeSite> {
  const platform = await createNodePlatform(config, options);
  // Core is migrated when the database opens; the plugins' own tables come right after.
  if (options.server?.plugins) await migratePlugins(platform.db, options.server.plugins);
  const siteOrigin = options.siteOrigin;
  const server = createServer({
    ...options.server,
    admin: { ...(siteOrigin && { siteOrigin }), ...options.server?.admin },
  });
  const adminDir = options.adminDir === undefined ? installedAdminDir() : options.adminDir;
  const admin = adminDir ? diskAssets(adminDir) : null;
  const captchaHosts = options.server?.public?.captchaHosts ?? [];
  const stopJobs = options.scheduler === "external" ? () => {} : startJobs(server, platform);
  const fetch = async (request: Request, env: HttpBindings | Http2Bindings) =>
    (await serveStatic(request, platform.assets, admin, { captchaHosts, config })) ??
    server.fetch(request, { platform, clientIp: clientIpOf(env.incoming, options.proxyHeader) });
  const http = await new Promise<ReturnType<typeof serve>>((resolve, reject) => {
    const listen = { port: options.port ?? 3000, ...(options.hostname && { hostname: options.hostname }) };
    const started = serve({ fetch, ...listen }, () => resolve(started));
    started.once("error", reject);
  }).catch((error: unknown) => {
    stopJobs();
    platform.close();
    throw error;
  });
  const { address, port, family } = http.address() as AddressInfo;
  const host = family === "IPv6" ? `[${address}]` : address;
  return {
    url: `http://${host}:${port}`,
    platform,
    server,
    async close() {
      stopJobs();
      await closeHttp(http);
      await platform.background.drain();
      platform.close();
    },
  };
}
