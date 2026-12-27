import type { Db } from "../db/db.js";
import type { LogSink } from "../logger.js";
import type { Assets } from "./assets.js";
import type { Background } from "./background.js";
import type { Captcha } from "./captcha.js";
import type { Clock } from "./clock.js";
import type { EmailSender } from "./email.js";
import type { OutgoingFetch } from "./fetch.js";
import type { Ids } from "./ids.js";
import type { Kv } from "./kv.js";
import type { PageCache } from "./page-cache.js";
import type { PictureSizes } from "./pictures.js";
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
  /**
   * Origin of the public site when the admin has an address of its own, like `admin.example.com`
   * (ADR 0100). Missing: one address for both, with the admin at `/admin`.
   */
  siteOrigin?: string;
  /**
   * Server secret for keyed hashes, token signing and encryption at rest. Never logged. Made from
   * at least 32 random bytes (for example `openssl rand -base64 32`); `assertCoreConfig` checks it.
   */
  authSecret: string;
  /**
   * Ids of the plugins this site may turn on. Missing: every installed plugin. The operator
   * sets it in the adapter's config; it wins over the stored plugin states.
   */
  allowedPlugins?: readonly string[];
  /**
   * Where the first owner may ask for the setup link by email. The operator sets it, never a request.
   * Missing: the link comes from the command line only.
   */
  ownerEmail?: string;
  /** Sign-in emails come from a sender shared between sites: the owner sees a reminder to get their own. */
  sharedEmail?: boolean;
};

type Addresses = Pick<CoreConfig, "adminOrigin" | "siteOrigin">;

/** Whether the admin has an address of its own (ADR 0100). */
export const hasOwnAdminAddress = ({ adminOrigin, siteOrigin }: Addresses): boolean =>
  siteOrigin !== undefined && siteOrigin !== adminOrigin;

/** The address of an admin screen: `path` starts with `/`. Its own address has the admin at the root. */
export const adminUrlOf = (config: Addresses, path = ""): string =>
  `${config.adminOrigin}${hasOwnAdminAddress(config) ? "" : "/admin"}${path}`;

/** The shortest server secret core accepts (32 random bytes encode to more than this). */
export const MIN_AUTH_SECRET_LENGTH = 32;
// A secret with so few different characters is a placeholder, not random bytes.
const MIN_DISTINCT_CHARACTERS = 8;

const LOOPBACK = /^(?:localhost|127(?:\.\d{1,3}){3}|\[::1\])$/;

/**
 * Refuses settings core cannot run safely with. The adapter calls it at start, so a site with a
 * weak secret or a plain-http admin never starts; `createDeps` calls it too, so no request runs with one.
 */
export function assertCoreConfig(config: CoreConfig): void {
  // Plain http sends the session cookie without `Secure`: only for development on this machine.
  for (const name of ["adminOrigin", "siteOrigin"] as const) {
    const value = config[name];
    if (value === undefined && name === "siteOrigin") continue;
    const url = value !== undefined && URL.canParse(value) ? new URL(value) : null;
    if (url?.protocol !== "https:" && !(url?.protocol === "http:" && LOOPBACK.test(url.hostname)))
      throw new Error(`${name} must be https (plain http only on localhost)`);
  }
  const secret = config.authSecret;
  if (secret.length < MIN_AUTH_SECRET_LENGTH || new Set(secret).size < MIN_DISTINCT_CHARACTERS) {
    throw new Error(
      `authSecret must be at least ${MIN_AUTH_SECRET_LENGTH} characters made from random bytes`,
    );
  }
}

/** Every port in one object: the adapter builds it and hands it to the server. */
export type Platform = {
  db: Db;
  storage: Storage;
  /** Smaller copies of photos, made on the server. Missing: the browser makes them (ADR 0107). */
  pictures?: PictureSizes;
  kv: Kv;
  cache: PageCache;
  background: Background;
  rateLimit: RateLimiter;
  captcha: Captcha;
  email: EmailSender;
  fetch: OutgoingFetch;
  assets: Assets;
  clock: Clock;
  ids: Ids;
  log: LogSink;
  config: CoreConfig;
};
