import { describe, expect, it } from "vitest";
import { createDeps } from "./deps.js";
import type { Platform } from "./ports/index.js";
import {
  collectingBackground,
  fakeCaptcha,
  fixedClock,
  globalFetch,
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
    fetch: globalFetch,
    assets: memoryAssets({}),
    clock,
    ids: seqIds(),
    log: sink.sink,
    config: {
      env: "test",
      adminOrigin: "https://admin.example.test",
      authSecret: "a-test-secret-of-32-or-more-chars",
      allowedPlugins: [],
    },
  };
}

describe("createDeps", () => {
  it("refuses a short or placeholder server secret", async () => {
    const platform = await testPlatform();
    for (const authSecret of ["too-short", "a".repeat(64), "abababababababababababababababab"]) {
      expect(() => createDeps({ ...platform, config: { ...platform.config, authSecret } }, "r")).toThrow(
        /authSecret/,
      );
    }
  });

  it("refuses a plain-http admin origin unless it is this machine", async () => {
    const platform = await testPlatform();
    const withOrigin = (adminOrigin: string) => () =>
      createDeps({ ...platform, config: { ...platform.config, adminOrigin } }, "r");
    for (const origin of ["http://admin.example.test", "http://192.168.1.5:3000", "not a url"]) {
      expect(withOrigin(origin)).toThrow(/adminOrigin/);
    }
    for (const origin of ["https://admin.example.test", "http://localhost:3000", "http://127.0.0.1:8787"]) {
      expect(withOrigin(origin)).not.toThrow();
    }
    expect(withOrigin("http://[::1]:3000")).not.toThrow();
  });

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
