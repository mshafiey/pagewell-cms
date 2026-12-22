import { afterEach, describe, expect, it, vi } from "vitest";
import { turnstileCaptcha } from "./turnstile.js";

const keys = { siteKey: "site", secretKey: "secret" };
const answer = (body: unknown, status = 200) => vi.fn(async () => Response.json(body, { status }));

describe("turnstileCaptcha", () => {
  afterEach(() => vi.restoreAllMocks());

  it("passes a token Cloudflare accepts for the same host name", async () => {
    const fetcher = answer({ success: true, hostname: "example.com" });
    const captcha = turnstileCaptcha(keys, fetcher as unknown as typeof fetch);
    expect(captcha.siteKey).toBe("site");
    expect(await captcha.verify({ token: "t", hostname: "example.com", ip: "192.0.2.1" })).toBe(true);
    const body = (fetcher.mock.calls[0] as unknown as [string, { body: FormData }])[1].body;
    expect([body.get("secret"), body.get("response"), body.get("remoteip")]).toEqual([
      "secret",
      "t",
      "192.0.2.1",
    ]);
  });

  it("fails a token solved on another host, a refused one and a network error", async () => {
    const other = turnstileCaptcha(
      keys,
      answer({ success: true, hostname: "evil.test" }) as unknown as typeof fetch,
    );
    expect(await other.verify({ token: "t", hostname: "example.com" })).toBe(false);
    const refused = turnstileCaptcha(keys, answer({ success: false }) as unknown as typeof fetch);
    expect(await refused.verify({ token: "t", hostname: "example.com" })).toBe(false);
    const down = turnstileCaptcha(keys, (async () => {
      throw new Error("offline");
    }) as unknown as typeof fetch);
    expect(await down.verify({ token: "t", hostname: "example.com" })).toBe(false);
  });

  it("refuses when Cloudflare does not answer in 5 seconds", async () => {
    const over = new AbortController();
    const timeout = vi.spyOn(AbortSignal, "timeout").mockReturnValue(over.signal);
    const silent = (_: string, init: RequestInit) =>
      new Promise<Response>((_resolve, reject) => {
        init.signal?.addEventListener("abort", () => reject(init.signal?.reason));
      });
    const captcha = turnstileCaptcha(keys, silent as unknown as typeof fetch);
    const answered = captcha.verify({ token: "t", hostname: "example.com" });
    over.abort(new DOMException("timed out", "TimeoutError"));
    expect(await answered).toBe(false);
    expect(timeout).toHaveBeenCalledWith(5000);
  });
});
