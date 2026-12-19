import { type Clock, clockMs, systemClock } from "./clock.js";

/** Port for rate limits. Core owns the rule names and numbers; adapters only enforce them. */
export type RateLimiter = { limit(rule: RateRule, key: string): Promise<{ success: boolean }> };

export type RateRule = "admin" | "auth" | "account" | "open" | "mcp" | "public";

export type RateLimit = { limit: number; periodSeconds: number };

/**
 * Requests per key and period. `auth`: sign-in forms; `account`: costly account actions
 * (reset, invite); `open`: unauthenticated API calls; `public`: visitor forms and search.
 */
export const RATE_LIMITS: Readonly<Record<RateRule, RateLimit>> = {
  admin: { limit: 300, periodSeconds: 60 },
  auth: { limit: 20, periodSeconds: 60 },
  account: { limit: 5, periodSeconds: 60 },
  open: { limit: 60, periodSeconds: 60 },
  mcp: { limit: 120, periodSeconds: 60 },
  public: { limit: 60, periodSeconds: 60 },
};

// Past this many tracked keys, counters of finished windows are dropped.
const SWEEP_AT = 10_000;

/**
 * Fixed-window counter in memory: for tests and a single process. Counts are not shared
 * between processes and are lost on restart.
 */
export function memoryRateLimiter(clock: Clock = systemClock, limits = RATE_LIMITS): RateLimiter {
  const counters = new Map<string, { window: number; count: number }>();
  const windowOf = (rule: RateRule) => Math.floor(clockMs(clock) / (limits[rule].periodSeconds * 1000));

  const sweep = () => {
    for (const [id, counter] of counters) {
      const rule = id.slice(0, id.indexOf(":")) as RateRule;
      if (counter.window !== windowOf(rule)) counters.delete(id);
    }
  };

  return {
    async limit(rule, key) {
      if (counters.size >= SWEEP_AT) sweep();
      const id = `${rule}:${key}`;
      const window = windowOf(rule);
      const current = counters.get(id);
      const count = current?.window === window ? current.count + 1 : 1;
      counters.set(id, { window, count });
      return { success: count <= limits[rule].limit };
    },
  };
}
