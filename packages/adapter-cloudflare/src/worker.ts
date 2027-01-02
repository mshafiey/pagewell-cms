import { createLogger } from "@pagewell/core";
import { coreMigrations, type Db, pendingMigrations } from "@pagewell/core/db";
import { createPluginRegistry, type PluginDefinition, type PluginRegistry } from "@pagewell/core/plugins";
import type { CoreConfig } from "@pagewell/core/ports";
import { createServer, type ServerOptions, serveStatic, TURNSTILE_ORIGIN } from "@pagewell/server";
import { DrizzleQueryError } from "drizzle-orm";
import { bindingAssets } from "./assets.js";
import type { ExecutionContext, ScheduledController } from "./bindings.js";
import type { CloudflareEnv } from "./env.js";
import { type CloudflarePlatformOptions, createCloudflarePlatform } from "./platform.js";

export type WorkerOptions = {
  /** The installed plugins (`plugins` of `pagewell.config.ts`). */
  plugins?: readonly PluginDefinition[];
  /** More server options: extra MCP tools and guides. */
  server?: Omit<ServerOptions, "plugins">;
  platform?: CloudflarePlatformOptions;
};

export type PagewellWorker = {
  fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Promise<Response>;
  scheduled(controller: ScheduledController, env: CloudflareEnv, ctx: ExecutionContext): Promise<void>;
};

const IP = /^[0-9a-fA-F.:]{2,45}$/;

/** The caller's address: Cloudflare sets `CF-Connecting-IP` on every request and a caller cannot. */
export function clientIpOf(request: Request): string | undefined {
  const ip = request.headers.get("cf-connecting-ip")?.trim();
  return ip && IP.test(ip) ? ip : undefined;
}

const LOCAL_HOSTS = ["localhost", "127.0.0.1", "[::1]"];

/**
 * A local site has no bot check. A deployed Worker whose `PUBLIC_URL` was left on localhost would run
 * like one in front of everybody, so a local site answers on this computer's own addresses only.
 */
function refuseLocalOnTheWeb(request: Request, env: CoreConfig["env"]): void {
  if (env !== "local" || LOCAL_HOSTS.includes(new URL(request.url).hostname)) return;
  throw new Error("PUBLIC_URL is a localhost address on a live site: set it to the site's https address");
}

// The answer when the Worker's settings or database are not ready; the reason goes to the log only.
const notSetUp = () =>
  new Response("This site is not set up yet.", {
    status: 503,
    headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
  });

/** The pending migrations of core and every plugin, as `scope/id`. */
async function pendingOf(db: Db, plugins: PluginRegistry): Promise<string[]> {
  const scopes = [{ scope: "core", migrations: coreMigrations }];
  for (const p of plugins) scopes.push({ scope: p.id, migrations: p.migrations });
  const pending: string[] = [];
  for (const { scope, migrations } of scopes) {
    if (migrations.length === 0) continue;
    for (const id of await pendingMigrations(db, migrations, scope)) pending.push(`${scope}/${id}`);
  }
  return pending;
}

/**
 * The Worker of a Pagewell site: `export default createWorker({ plugins })`. Each request gets its
 * own platform from the bindings. Migrations are applied before a deploy (`wrangler d1 migrations
 * apply`), never in a request: the first one alone has more statements than the free plan allows
 * per request. Each isolate checks once that none is pending, and answers 503 until then.
 */
export function createWorker(options: WorkerOptions = {}): PagewellWorker {
  const plugins = createPluginRegistry(options.plugins ?? []);
  const server = createServer({
    ...options.server,
    public: { captchaHosts: [TURNSTILE_ORIGIN], ...options.server?.public },
    plugins,
  });
  const log = createLogger("worker", options.platform?.log);
  let migrated = false;
  const ready = async (db: Db): Promise<boolean> => {
    if (migrated) return true;
    let pending: string[];
    try {
      pending = await pendingOf(db, plugins);
    } catch (error) {
      if (!(error instanceof DrizzleQueryError)) throw error;
      // The database gives no answer (a daily limit): the site can still show its stored pages (ADR 0111).
      log.error("the migrations could not be checked", { error });
      return true;
    }
    if (pending.length > 0) log.error("migrations are pending: apply them before a deploy", { pending });
    migrated = pending.length === 0;
    return migrated;
  };
  const platformOf = (env: CloudflareEnv, ctx: ExecutionContext) =>
    createCloudflarePlatform(env, ctx, options.platform);
  return {
    async fetch(request, env, ctx) {
      let platform: ReturnType<typeof platformOf>;
      try {
        platform = platformOf(env, ctx);
        refuseLocalOnTheWeb(request, platform.config.env);
      } catch (error) {
        log.error("settings are missing or wrong", { error });
        return notSetUp();
      }
      const admin = bindingAssets(env.ASSETS, "admin/");
      const file = await serveStatic(request, platform.assets, admin, {
        captchaHosts: [TURNSTILE_ORIGIN],
        config: platform.config,
      });
      if (file) return file;
      if (!(await ready(platform.db))) return notSetUp();
      return server.fetch(request, { platform, ...optionalIp(request) });
    },
    async scheduled(_controller, env, ctx) {
      const platform = platformOf(env, ctx);
      if (await ready(platform.db)) await server.runJobs(platform);
    },
  };
}

function optionalIp(request: Request): { clientIp?: string } {
  const ip = clientIpOf(request);
  return ip ? { clientIp: ip } : {};
}
