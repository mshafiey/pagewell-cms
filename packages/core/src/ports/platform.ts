import type { Db } from "../db/db.js";
import type { LogSink } from "../logger.js";
import type { Assets } from "./assets.js";
import type { Background } from "./background.js";
import type { Captcha } from "./captcha.js";
import type { Clock } from "./clock.js";
import type { EmailSender } from "./email.js";
import type { Ids } from "./ids.js";
import type { Kv } from "./kv.js";
import type { PageCache } from "./page-cache.js";
import type { RateLimiter } from "./rate-limit.js";
import type { Storage } from "./storage.js";

/**
 * Settings core needs from the adapter. The adapter reads them from its environment and
 * checks them at start; core never reads environment variables. Fields come with their first caller.
 */
export type CoreConfig = {
  env: "local" | "test" | "production";
  /** Origin of the admin (CSRF checks, WebAuthn relying party, OAuth issuer). */
  adminOrigin: string;
  /** Server secret for keyed hashes, token signing and encryption at rest. Never logged. */
  authSecret: string;
  /**
   * Ids of the plugins this site may turn on. Missing: every installed plugin. The operator
   * sets it in the adapter's config; it wins over the stored plugin states.
   */
  allowedPlugins?: readonly string[];
};

/** Every port in one object: the adapter builds it and hands it to the server. */
export type Platform = {
  db: Db;
  storage: Storage;
  kv: Kv;
  cache: PageCache;
  background: Background;
  rateLimit: RateLimiter;
  captcha: Captcha;
  email: EmailSender;
  assets: Assets;
  clock: Clock;
  ids: Ids;
  log: LogSink;
  config: CoreConfig;
};
