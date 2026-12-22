import { mkdirSync } from "node:fs";
import { join } from "node:path";
import { createLogger } from "@pagewell/core";
import {
  assertCoreConfig,
  type Captcha,
  type CoreConfig,
  createIds,
  type EmailSender,
  type LogSink,
  memoryAssets,
  memoryRateLimiter,
  type Platform,
  systemClock,
} from "@pagewell/core/ports";
import { diskAssets } from "./assets.js";
import { type NodeBackground, nodeBackground } from "./background.js";
import { guardedFetch } from "./fetch.js";
import { sqliteKv } from "./kv.js";
import { lruPageCache, type PageCacheLimits } from "./page-cache.js";
import { openDatabase } from "./sqlite.js";
import { diskStorage } from "./storage.js";

export type NodePlatformOptions = {
  /** Folder of the site's data: `pagewell.db` and the `media/` and `backups/` files. Made if missing. */
  dataDir: string;
  /**
   * Folder of shipped files: `samples/`, `ui.js`, `forms.js`, `favicon.svg`, `fonts/`. Several folders
   * are read as one: the first that has the file wins. Missing: none.
   */
  assetsDir?: string | readonly string[];
  /** The bot check on sign-in and visitor forms. Required in production; elsewhere every token passes. */
  captcha?: Captcha;
  /** Sends sign-in and reset emails. Missing: no email is sent (setup and recovery work without). */
  email?: EmailSender;
  /** Size caps of the in-memory page cache. */
  pageCache?: PageCacheLimits;
  /** Where log lines go. Missing: standard output and error. */
  log?: LogSink;
};

export type NodePlatform = Platform & { background: NodeBackground; close(): void };

const consoleSink: LogSink = (level, line) =>
  (level === "info" ? process.stdout : process.stderr).write(`${line}\n`);

// Local development only: a site that runs in production must name a real check.
const offCaptcha: Captcha = { verify: async () => true };

const noEmail: EmailSender = { outbox: [], send: async () => false };

function pickCaptcha(config: CoreConfig, captcha: Captcha | undefined): Captcha {
  if (captcha) return captcha;
  if (config.env === "production") throw new Error("a captcha is required in production");
  return offCaptcha;
}

/** Every port on Node, from one data folder. Checks the config and applies pending migrations first. */
export async function createNodePlatform(
  config: CoreConfig,
  options: NodePlatformOptions,
): Promise<NodePlatform> {
  assertCoreConfig(config);
  const captcha = pickCaptcha(config, options.captcha);
  mkdirSync(options.dataDir, { recursive: true });
  const { conn, db } = await openDatabase(join(options.dataDir, "pagewell.db"));
  const log = options.log ?? consoleSink;
  const clock = systemClock;
  return {
    db,
    storage: diskStorage(options.dataDir),
    kv: sqliteKv(conn, clock),
    cache: lruPageCache(options.pageCache),
    background: nodeBackground(createLogger("background", log)),
    rateLimit: memoryRateLimiter(clock),
    captcha,
    email: options.email ?? noEmail,
    fetch: guardedFetch(),
    assets: options.assetsDir ? diskAssets(options.assetsDir) : memoryAssets({}),
    clock,
    ids: createIds(),
    log,
    config,
    close: () => conn.close(),
  };
}
