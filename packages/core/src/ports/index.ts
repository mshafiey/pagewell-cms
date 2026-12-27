// Port types: what core needs from the platform. Adapters fill them; the in-memory fakes
// are for tests (and `memoryRateLimiter` for a single process). The `Db` port and its helpers
// live in `@pagewell/core/db`; `createTestDb` in `@pagewell/core/testing`.
export type { Db } from "../db/db.js";
export type { LogLevel, LogSink } from "../logger.js";
export { type Assets, memoryAssets } from "./assets.js";
export { type Background, type CollectingBackground, collectingBackground } from "./background.js";
export { type Captcha, type CaptchaInput, type FakeCaptcha, fakeCaptcha } from "./captcha.js";
export { type Clock, clockMs, type FixedClock, fixedClock, systemClock } from "./clock.js";
export { type EmailMessage, type EmailSender, recordingEmail } from "./email.js";
export { globalFetch, type OutgoingFetch, type OutgoingInit } from "./fetch.js";
export { createIds, type Ids, seqIds, ulid } from "./ids.js";
export { type Kv, type MemoryKv, MIN_KV_TTL_SECONDS, memoryKv } from "./kv.js";
export { type LogEntry, memoryLogSink } from "./log-sink.js";
export { type MemoryPageCache, memoryPageCache, type PageCache } from "./page-cache.js";
export { halvingPictureSizes, type PictureSizes } from "./pictures.js";
export {
  adminUrlOf,
  assertCoreConfig,
  type CoreConfig,
  hasOwnAdminAddress,
  MIN_AUTH_SECRET_LENGTH,
  type Platform,
} from "./platform.js";
export {
  memoryRateLimiter,
  RATE_LIMITS,
  type RateLimit,
  type RateLimiter,
  type RateRule,
} from "./rate-limit.js";
export {
  type HttpMetadata,
  type MemoryStorage,
  memoryStorage,
  type Storage,
  type StoredFile,
  type StoredObject,
  type StoredPage,
} from "./storage.js";
