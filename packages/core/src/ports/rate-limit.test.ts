import { describe, expect, it } from "vitest";
import { fixedClock } from "./clock.js";
import { memoryRateLimiter, RATE_LIMITS, type RateRule } from "./rate-limit.js";

async function hits(limiter: ReturnType<typeof memoryRateLimiter>, rule: RateRule, key: string, n: number) {
  const results: boolean[] = [];
  for (let i = 0; i < n; i++) results.push((await limiter.limit(rule, key)).success);
  return results;
}

describe("memoryRateLimiter", () => {
  it("allows the rule's limit in one window and refuses the next request", async () => {
    const limiter = memoryRateLimiter(fixedClock());
    const results = await hits(limiter, "account", "203.0.113.7", RATE_LIMITS.account.limit + 1);
    expect(results.filter(Boolean)).toHaveLength(RATE_LIMITS.account.limit);
    expect(results.at(-1)).toBe(false);
  });

  it("counts each rule and key on its own", async () => {
    const limiter = memoryRateLimiter(fixedClock());
    await hits(limiter, "account", "a", RATE_LIMITS.account.limit);
    expect((await limiter.limit("account", "b")).success).toBe(true);
    expect((await limiter.limit("auth", "a")).success).toBe(true);
  });

  it("starts counting again in the next window", async () => {
    const clock = fixedClock("2026-01-01T00:00:00.000Z");
    const limiter = memoryRateLimiter(clock, { ...RATE_LIMITS, auth: { limit: 1, periodSeconds: 60 } });
    expect(await hits(limiter, "auth", "a", 2)).toEqual([true, false]);
    clock.advance(60_000);
    expect((await limiter.limit("auth", "a")).success).toBe(true);
  });

  it("keeps working after many keys (old windows are dropped)", async () => {
    const clock = fixedClock();
    const limiter = memoryRateLimiter(clock);
    for (let i = 0; i < 10_000; i++) await limiter.limit("public", `ip-${i}`);
    clock.advance(60_000);
    expect((await limiter.limit("public", "ip-0")).success).toBe(true);
  });

  it("has a positive limit and period for every rule", () => {
    for (const { limit, periodSeconds } of Object.values(RATE_LIMITS)) {
      expect(limit).toBeGreaterThan(0);
      expect(periodSeconds).toBeGreaterThan(0);
    }
  });
});
