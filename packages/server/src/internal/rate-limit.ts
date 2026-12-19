import type { RateRule } from "@pagewell/core/ports";
import { AppError, ipRateKey } from "@pagewell/core/public";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import type { RequestInfo, ServerEnv } from "../env.js";

/** What a limit needs from a request, on the admin and the public app. */
type WithInfo = Pick<Context<{ Bindings: RequestInfo }>, "env" | "header">;

/** One count on `rule` for `key`; past the limit the request is refused with `retry-after`. */
export async function enforceLimit(c: WithInfo, rule: RateRule, key: string): Promise<void> {
  const { success } = await c.env.platform.rateLimit.limit(rule, key);
  if (success) return;
  c.header("retry-after", "60"); // every window is 60 seconds
  throw new AppError("rate_limited", "Too many requests. Wait a minute and try again.");
}

/** The caller's address as the adapter found it, IPv6 grouped by /64. */
export const clientIp = (c: WithInfo): string => ipRateKey(c.env.clientIp);

/**
 * The sign-in count's key. Without the caller's address every sign-in would share one count (one
 * attacker locks everyone out, or guesses under one shared limit), so sign-in fails closed instead:
 * the error is logged as a server failure that the operator fixes in the adapter.
 */
export const authKey = (c: WithInfo): string => {
  if (!c.env.clientIp) throw new Error("The adapter passed no clientIp: sign-in is refused");
  return clientIp(c);
};

/** Middleware: one count per request on `rule`, keyed by the caller's address unless `key` says else. */
export const rateLimit = (rule: RateRule, key: (c: Context<ServerEnv>) => string = clientIp) =>
  createMiddleware<ServerEnv>(async (c, next) => {
    await enforceLimit(c, rule, key(c));
    await next();
  });
