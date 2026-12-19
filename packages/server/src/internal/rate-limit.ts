import { AppError, ipRateKey } from "@pagewell/core";
import type { RateRule } from "@pagewell/core/ports";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";

/** One count on `rule` for `key`; past the limit the request is refused with `retry-after`. */
export async function enforceLimit(c: Context<ServerEnv>, rule: RateRule, key: string): Promise<void> {
  const { success } = await c.env.platform.rateLimit.limit(rule, key);
  if (success) return;
  c.header("retry-after", "60"); // every window is 60 seconds
  throw new AppError("rate_limited", "Too many requests. Wait a minute and try again.");
}

/** The caller's address as the adapter found it, IPv6 grouped by /64. */
export const clientIp = (c: Context<ServerEnv>): string => ipRateKey(c.env.clientIp);

/** Middleware: one count per request on `rule`, keyed by the caller's address unless `key` says else. */
export const rateLimit = (rule: RateRule, key: (c: Context<ServerEnv>) => string = clientIp) =>
  createMiddleware<ServerEnv>(async (c, next) => {
    await enforceLimit(c, rule, key(c));
    await next();
  });
