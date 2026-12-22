import type { Captcha } from "@pagewell/core/ports";

const SITEVERIFY = "https://challenges.cloudflare.com/turnstile/v0/siteverify";

/** A check that takes longer than this is a failed one, so a sign-in never waits without an end. */
const TIMEOUT_MS = 5000;

/** The origin forms load the Turnstile script and frame from; the page CSP must allow it. */
export const TURNSTILE_ORIGIN = "https://challenges.cloudflare.com";

type Siteverify = { success?: unknown; hostname?: unknown };

/**
 * Cloudflare Turnstile as the `Captcha` port. A token counts only when Cloudflare says it was solved
 * on the expected host name. Never throws: a network error, no answer in time or an odd answer is a failed check.
 */
export function turnstileCaptcha(
  keys: { siteKey: string; secretKey: string },
  fetcher: typeof fetch = fetch,
): Captcha {
  return {
    siteKey: keys.siteKey,
    async verify({ token, hostname, ip }) {
      const body = new FormData();
      body.set("secret", keys.secretKey);
      body.set("response", token);
      if (ip) body.set("remoteip", ip);
      try {
        const res = await fetcher(SITEVERIFY, {
          method: "POST",
          body,
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
        if (!res.ok) return false;
        const answer = (await res.json()) as Siteverify;
        return answer.success === true && answer.hostname === hostname;
      } catch {
        return false;
      }
    },
  };
}
