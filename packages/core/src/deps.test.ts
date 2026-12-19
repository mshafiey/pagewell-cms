import { describe, expect, it } from "vitest";
import { createDeps } from "./deps.js";
import type { Platform } from "./ports/index.js";
import {
  collectingBackground,
  fakeCaptcha,
  fixedClock,
  memoryAssets,
  memoryKv,
  memoryLogSink,
  memoryPageCache,
  memoryRateLimiter,
  memoryStorage,
  recordingEmail,
  seqIds,
} from "./ports/index.js";
import { createTestDb } from "./testing/index.js";

async function testPlatform(sink = memoryLogSink()): Promise<Platform> {
  const clock = fixedClock();
  return {
    db: await createTestDb(),
    storage: memoryStorage(),
    kv: memoryKv(clock),
    cache: memoryPageCache(),
    background: collectingBackground(),
    rateLimit: memoryRateLimiter(clock),
    captcha: fakeCaptcha(),
    email: recordingEmail(),
    assets: memoryAssets({}),
    clock,
    ids: seqIds(),
    log: sink.sink,
    config: { env: "test", adminOrigin: "https://admin.example.test", authSecret: "x", allowedPlugins: [] },
  };
}

describe("createDeps", () => {
  it("hands the services the platform's ports and config", async () => {
    const platform = await testPlatform();
    const deps = createDeps(platform, "req-1");
    expect(deps.db).toBe(platform.db);
    expect(deps.kv).toBe(platform.kv);
    expect(deps.storage).toBe(platform.storage);
    expect(deps.clock).toBe(platform.clock);
    expect(deps.config.allowedPlugins).toEqual([]);
  });

  it("logs to the platform's sink with the request id", async () => {
    const sink = memoryLogSink();
    createDeps(await testPlatform(sink), "req-2").log.info("hello");
    expect(sink.entries[0]?.record).toMatchObject({ message: "hello", requestId: "req-2" });
  });

  it("gives each request its own hooks", async () => {
    const platform = await testPlatform();
    expect(createDeps(platform, "a").hooks).not.toBe(createDeps(platform, "b").hooks);
  });
});
