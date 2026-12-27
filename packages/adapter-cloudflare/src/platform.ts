import { createLogger } from "@pagewell/core";
import {
  assertCoreConfig,
  type Background,
  type Captcha,
  type CoreConfig,
  createIds,
  type EmailSender,
  type LogSink,
  type PageCache,
  type Platform,
  systemClock,
} from "@pagewell/core/ports";
import { emailSenderFrom, turnstileCaptcha } from "@pagewell/server";
import { bindingAssets } from "./assets.js";
import type { EdgeCache, ExecutionContext } from "./bindings.js";
import { d1Db } from "./d1.js";
import { type CloudflareEnv, coreConfigOf, turnstileKeysOf } from "./env.js";
import { workerFetch } from "./fetch.js";
import { workersKv } from "./kv.js";
import { edgePageCache } from "./page-cache.js";
import { bindingPictureSizes } from "./pictures.js";
import { r2Storage } from "./r2.js";
import { bindingRateLimiter } from "./rate-limit.js";

export type CloudflarePlatformOptions = {
  /** Sends sign-in and reset emails. Default: Brevo or Resend from the Worker's settings, else none. */
  email?: EmailSender;
  /** The page cache. Default: the edge cache of the data center (`caches.default`). */
  cache?: EdgeCache;
  /** Where log lines go. Default: the Worker's console (Workers Logs). */
  log?: LogSink;
};

const consoleSink: LogSink = (level, line) => (level === "info" ? console.log(line) : console.error(line));

// Local development only (`wrangler dev`): a site in production must have Turnstile keys.
const offCaptcha: Captcha = { verify: async () => true };

function pickCaptcha(config: CoreConfig, env: CloudflareEnv): Captcha {
  const keys = turnstileKeysOf(env);
  if (keys) return turnstileCaptcha(keys);
  if (config.env === "production") throw new Error("Turnstile keys are required in production");
  return offCaptcha;
}

/** Work after the reply: `waitUntil` keeps the Worker alive for it; a failure is logged, never thrown. */
function waitUntilBackground(ctx: ExecutionContext, log: LogSink): Background {
  const logger = createLogger("background", log);
  return {
    run(task) {
      ctx.waitUntil(task.catch((error: unknown) => logger.error("background task failed", { error })));
    },
  };
}

function defaultCache(): PageCache {
  const edge = (globalThis as { caches?: { default?: EdgeCache } }).caches?.default;
  if (!edge) throw new Error("No edge cache here: pass `cache`");
  return edgePageCache(edge);
}

/** Every port on Workers, built for one request (or one cron run) from the bindings. */
export function createCloudflarePlatform(
  env: CloudflareEnv,
  ctx: ExecutionContext,
  options: CloudflarePlatformOptions = {},
): Platform {
  const config = coreConfigOf(env);
  assertCoreConfig(config);
  const log = options.log ?? consoleSink;
  return {
    db: d1Db(env.DB),
    storage: r2Storage(env.MEDIA),
    ...(env.IMAGES && { pictures: bindingPictureSizes(env.IMAGES) }),
    kv: workersKv(env.KV),
    cache: options.cache ? edgePageCache(options.cache) : defaultCache(),
    background: waitUntilBackground(ctx, log),
    rateLimit: bindingRateLimiter(env),
    captcha: pickCaptcha(config, env),
    email: options.email ?? emailSenderFrom(env, log),
    fetch: workerFetch(),
    assets: bindingAssets(env.ASSETS),
    clock: systemClock,
    ids: createIds(),
    log,
    config,
  };
}
