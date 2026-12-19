// Test-only: a platform made of the in-memory fakes and a fresh database, and a client that calls an app
// the way the admin in a browser does (admin origin, session cookie).
import { createDeps, createSetupLink } from "@pagewell/core";
import {
  type CollectingBackground,
  type CoreConfig,
  collectingBackground,
  type FakeCaptcha,
  type FixedClock,
  fakeCaptcha,
  fixedClock,
  type MemoryPageCache,
  memoryAssets,
  memoryKv,
  memoryLogSink,
  memoryPageCache,
  memoryRateLimiter,
  memoryStorage,
  type Platform,
  RATE_LIMITS,
  type RateLimit,
  type RateRule,
  recordingEmail,
  seqIds,
} from "@pagewell/core/ports";
import { createTestDb } from "@pagewell/core/testing";
import type { Hono } from "hono";
import type { RequestInfo, ServerEnv } from "./env.js";

export const ADMIN_ORIGIN = "https://admin.example.test";
export const OWNER = { username: "owner", password: "a long owner password for tests", displayName: "Owner" };

const NO_LIMITS = Object.fromEntries(
  Object.keys(RATE_LIMITS).map((rule) => [rule, { limit: 1_000_000, periodSeconds: 60 }]),
) as Record<RateRule, RateLimit>;

export type TestPlatform = Platform & {
  clock: FixedClock;
  cache: MemoryPageCache;
  background: CollectingBackground;
  captcha: FakeCaptcha;
  /** SQL of each query since the database was made; empty it before a request to count that request. */
  queries: string[];
};

/** A platform of fakes. Rate limits are off unless a test passes its own `limits`. */
export async function createTestPlatform(
  options: { config?: Partial<CoreConfig>; limits?: Partial<Record<RateRule, RateLimit>> } = {},
): Promise<TestPlatform> {
  const queries: string[] = [];
  const db = await createTestDb({ onQuery: (sql) => queries.push(sql) });
  const clock = fixedClock();
  return {
    db,
    storage: memoryStorage({ clock }),
    kv: memoryKv(clock),
    cache: memoryPageCache(),
    background: collectingBackground(),
    rateLimit: memoryRateLimiter(clock, { ...NO_LIMITS, ...options.limits }),
    captcha: fakeCaptcha({ hostname: new URL(ADMIN_ORIGIN).hostname }),
    email: recordingEmail(),
    assets: memoryAssets({}),
    clock,
    ids: seqIds(),
    log: memoryLogSink().sink,
    config: {
      env: "test",
      adminOrigin: ADMIN_ORIGIN,
      authSecret: "test-secret-not-for-production-use",
      ...options.config,
    },
    queries,
  };
}

export type CallOptions = {
  body?: unknown;
  cookie?: string;
  /** `null`: send no `Origin` header. Default: the admin origin. */
  origin?: string | null;
  headers?: Record<string, string>;
  clientIp?: string;
};

export type Client = (method: string, path: string, options?: CallOptions) => Promise<Response>;

/** Calls `app` with `platform`, as the admin in a browser would. */
export function clientFor(app: Hono<ServerEnv>, platform: Platform): Client {
  return (method, path, options = {}) => {
    const headers: Record<string, string> = { "content-type": "application/json", ...options.headers };
    if (options.origin !== null) headers.origin = options.origin ?? ADMIN_ORIGIN;
    if (options.cookie) headers.cookie = options.cookie;
    const body = options.body === undefined ? undefined : JSON.stringify(options.body);
    const info: RequestInfo = { platform, clientIp: options.clientIp ?? "192.0.2.1" };
    return Promise.resolve(
      app.request(new URL(path, ADMIN_ORIGIN).toString(), { method, headers, body }, info),
    );
  };
}

/** The `name=value` pair of the session cookie a response set, or undefined. */
export function sessionCookieOf(res: Response): string | undefined {
  const header = res.headers.get("set-cookie") ?? "";
  const match = /(__Host-pw_session|pw_session)=([^;]+)/.exec(header);
  return match ? `${match[1]}=${match[2]}` : undefined;
}

/** The first owner the real way: a setup link from the operator, then the setup form. */
export async function setUpOwner(call: Client, platform: Platform, extra: { email?: string } = {}) {
  const link = await createSetupLink(createDeps(platform, "test"));
  if (!link) throw new Error("an owner exists already");
  const res = await call("POST", "/api/admin/auth/setup", {
    body: { token: link.token, ...OWNER, ...extra },
  });
  if (res.status !== 201) throw new Error(`setup answered ${res.status}`);
  const body = (await res.json()) as { userId: string; recoveryCodes: string[] };
  return { ...body, cookie: sessionCookieOf(res) as string };
}

function base32Decode(text: string): Uint8Array<ArrayBuffer> {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  let bits = "";
  for (const ch of text.replace(/=+$/, "")) bits += alphabet.indexOf(ch).toString(2).padStart(5, "0");
  const bytes = new Uint8Array(Math.floor(bits.length / 8));
  for (let i = 0; i < bytes.length; i++) bytes[i] = Number.parseInt(bits.slice(i * 8, i * 8 + 8), 2);
  return bytes;
}

/** The authenticator app's 6-digit code (RFC 6238) for a base32 secret at `now`. */
export async function totpCodeAt(secretB32: string, now: string): Promise<string> {
  const counter = new Uint8Array(8);
  new DataView(counter.buffer).setBigUint64(0, BigInt(Math.floor(Date.parse(now) / 30_000)));
  const raw = base32Decode(secretB32);
  const key = await crypto.subtle.importKey("raw", raw, { name: "HMAC", hash: "SHA-1" }, false, ["sign"]);
  const mac = new Uint8Array(await crypto.subtle.sign("HMAC", key, counter));
  const offset = (mac[19] as number) & 0xf;
  return String((new DataView(mac.buffer).getUint32(offset) & 0x7fffffff) % 1_000_000).padStart(6, "0");
}
