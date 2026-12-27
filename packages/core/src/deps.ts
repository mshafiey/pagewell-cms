import { createHooks, type Hooks } from "./hooks.js";
import { createLogger, type Logger } from "./logger.js";
import { assertCoreConfig, type CoreConfig, type Platform } from "./ports/platform.js";

/**
 * What a service needs, passed as its first parameter (no container). Built once per request
 * from the platform's ports, so the logger carries that request's id. Fields come with their
 * first caller.
 */
export type Deps = Pick<
  Platform,
  "db" | "kv" | "storage" | "pictures" | "fetch" | "clock" | "ids" | "config"
> & {
  hooks: Hooks;
  log: Logger;
};

/** The settings code may read without the server secret: what plugin code gets (ADR 0029). */
export type SecretFreeConfig = Pick<CoreConfig, "env" | "adminOrigin" | "siteOrigin" | "allowedPlugins">;

/** `Deps` without any secret. Services that need no secret take this, so plugins can call them. */
export type SecretFreeDeps = Omit<Deps, "config"> & { config: SecretFreeConfig };

/** The services' view of the platform for one request. */
export function createDeps(platform: Platform, requestId: string): Deps {
  assertCoreConfig(platform.config);
  const log = createLogger(requestId, platform.log);
  const { db, kv, storage, pictures, fetch, clock, ids, config } = platform;
  // An optional port is left out, not set to `undefined` (`exactOptionalPropertyTypes`).
  return {
    db,
    kv,
    storage,
    ...(pictures && { pictures }),
    fetch,
    clock,
    ids,
    config,
    hooks: createHooks(log),
    log,
  };
}
