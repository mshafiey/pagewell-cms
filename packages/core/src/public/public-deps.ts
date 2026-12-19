import type { Deps } from "../deps.js";
import { createLogger } from "../logger.js";
import type { Platform } from "../ports/platform.js";

/**
 * What the public site's services need for one request: no hooks, because the public side
 * changes nothing a hook listens to, and no storage or cache (the server holds those ports).
 */
export type PublicDeps = Pick<Deps, "db" | "clock" | "ids" | "config" | "log">;

export function createPublicDeps(platform: Platform, requestId: string): PublicDeps {
  const { db, clock, ids, config } = platform;
  return { db, clock, ids, config, log: createLogger(requestId, platform.log) };
}
