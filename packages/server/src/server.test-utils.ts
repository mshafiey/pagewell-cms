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
  globalFetch,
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
import type { RequestInfo } from "./env.js";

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
    fetch: globalFetch,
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
  /** JSON, or the raw bytes of a file upload, or a form (`FormData` or URL-encoded fields). */
  body?: unknown;
  cookie?: string;
  /** `null`: send no `Origin` header. Default: the admin origin. */
  origin?: string | null;
  headers?: Record<string, string>;
  clientIp?: string;
};

function encode(body: unknown): { body?: BodyInit; type?: string } {
  if (body === undefined) return {};
  if (body instanceof ArrayBuffer) return { body, type: "application/octet-stream" };
  if (body instanceof FormData) return { body };
  if (body instanceof URLSearchParams) return { body, type: "application/x-www-form-urlencoded" };
  return { body: JSON.stringify(body), type: "application/json" };
}

export type Client = (method: string, path: string, options?: CallOptions) => Promise<Response>;

/** Anything that answers a request with the request info: one app, or the whole server. */
type Answers = { fetch(request: Request, info: RequestInfo): Response | Promise<Response> };

/** Calls `app` with `platform`, as the admin in a browser would. */
export function clientFor(app: Answers, platform: Platform): Client {
  return (method, path, options = {}) => {
    const { body, type } = encode(options.body);
    const headers: Record<string, string> = { ...(type && { "content-type": type }), ...options.headers };
    if (options.origin !== null) headers.origin = options.origin ?? ADMIN_ORIGIN;
    if (options.cookie) headers.cookie = options.cookie;
    const info: RequestInfo = { platform, clientIp: options.clientIp ?? "192.0.2.1" };
    const request = new Request(new URL(path, ADMIN_ORIGIN), { method, headers, body: body ?? null });
    return Promise.resolve(app.fetch(request, info));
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

/** A whole PNG that says 800×600 (enough for the media checks); `fill` makes two files differ. */
export function pngFile(fill = 1): ArrayBuffer {
  const parts: (string | number[])[] = [
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
    "IHDR",
    [0, 0, 3, 0x20, 0, 0, 2, 0x58, 8, 6, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 10],
    "IDAT",
    [0x78, 0x9c, fill, ...new Array(11).fill(0)],
    [0, 0, 0, 0],
    "IEND",
    [0xae, 0x42, 0x60, 0x82],
  ];
  const bytes = parts.flatMap((p) => (typeof p === "string" ? [...p].map((ch) => ch.charCodeAt(0)) : p));
  return new Uint8Array(bytes).buffer;
}

async function pkcePair() {
  const verifier = "v".repeat(20) + crypto.randomUUID().replaceAll("-", "");
  const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)));
  const challenge = btoa(String.fromCharCode(...digest))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  return { verifier, challenge };
}

/**
 * An AI app connected the real way: it registers, the signed-in person allows it on the consent page,
 * and the app swaps the code for tokens. Returns the access token.
 */
export async function connectAiApp(call: Client, cookie: string): Promise<string> {
  const redirectUri = "https://ai-app.example.test/callback";
  const reg = await call("POST", "/oauth/register", {
    origin: null,
    body: { client_name: "Test AI", redirect_uris: [redirectUri] },
  });
  const { client_id } = (await reg.json()) as { client_id: string };
  const { verifier, challenge } = await pkcePair();
  const ask = {
    response_type: "code",
    client_id,
    redirect_uri: redirectUri,
    code_challenge: challenge,
    code_challenge_method: "S256",
  };
  const consent = await call("POST", "/api/admin/oauth/authorize", {
    cookie,
    body: { ...ask, approve: true },
  });
  const { redirectTo } = (await consent.json()) as { redirectTo: string };
  const code = new URL(redirectTo).searchParams.get("code") ?? "";
  const form = new URLSearchParams({
    grant_type: "authorization_code",
    code,
    client_id,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  const token = await call("POST", "/oauth/token", { origin: null, body: form });
  const { access_token } = (await token.json()) as { access_token: string };
  return access_token;
}
