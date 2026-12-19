import { describe, expect, it } from "vitest";
import { fixedClock } from "./clock.js";
import { memoryKv } from "./kv.js";

describe("memoryKv", () => {
  it("stores, reads and deletes a value", async () => {
    const kv = memoryKv();
    await kv.put("code:1", "user-1");
    expect(await kv.get("code:1")).toBe("user-1");
    await kv.delete("code:1");
    expect(await kv.get("code:1")).toBeNull();
  });

  it("forgets a value once its TTL has passed", async () => {
    const clock = fixedClock();
    const kv = memoryKv(clock);
    await kv.put("link:1", "x", { expirationTtl: 600 });
    clock.advance(599_999);
    expect(await kv.get("link:1")).toBe("x");
    clock.advance(1);
    expect(await kv.get("link:1")).toBeNull();
    expect(kv.data.has("link:1")).toBe(false);
  });

  it("refuses a TTL under 60 seconds, as real stores do", async () => {
    const kv = memoryKv();
    await expect(kv.put("k", "v", { expirationTtl: 59 })).rejects.toThrow(RangeError);
    await expect(kv.put("k", "v", { expirationTtl: Number.NaN })).rejects.toThrow(RangeError);
  });

  it("counts reads and writes", async () => {
    const kv = memoryKv();
    await kv.put("a", "1");
    await kv.put("a", "2");
    await kv.get("a");
    expect(kv.stats).toEqual({ reads: 1, writes: 2 });
  });
});
