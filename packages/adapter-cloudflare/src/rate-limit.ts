import { RATE_LIMITS, type RateLimiter, type RateRule } from "@pagewell/core/ports";
import type { RateLimitBinding } from "./bindings.js";

/** The binding name of each core rule: `RL_ADMIN`, `RL_AUTH`, … */
export const rateLimitBindingName = (rule: RateRule) => `RL_${rule.toUpperCase()}`;

export const RATE_RULES = Object.keys(RATE_LIMITS) as RateRule[];

/**
 * The `RateLimiter` port over rate-limit bindings, one per core rule. Core owns the numbers; the
 * Wrangler config repeats them (a test checks). Counts are per Cloudflare location.
 */
export function bindingRateLimiter(env: Readonly<Record<string, unknown>>): RateLimiter {
  const bindings = new Map<RateRule, RateLimitBinding>();
  for (const rule of RATE_RULES) {
    const binding = env[rateLimitBindingName(rule)] as RateLimitBinding | undefined;
    if (typeof binding?.limit !== "function") {
      throw new Error(
        `The rate-limit binding ${rateLimitBindingName(rule)} is missing from the Wrangler config`,
      );
    }
    bindings.set(rule, binding);
  }
  return { limit: (rule, key) => (bindings.get(rule) as RateLimitBinding).limit({ key }) };
}
