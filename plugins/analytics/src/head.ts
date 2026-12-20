import type { HeadTag } from "@pagewell/plugin-sdk";
import type { AnalyticsSettings } from "./settings.js";

/** Where the Cloudflare counter script comes from, and where it sends its numbers. */
export const CLOUDFLARE_HOSTS = {
  script: "static.cloudflareinsights.com",
  connect: "cloudflareinsights.com",
};

/**
 * The counter tag for live pages. Cloudflare's is one script file that reads the site token from a
 * `data-` attribute. GA4 needs an inline setup script, which the page CSP does not allow, so it adds
 * nothing yet.
 */
export function counterTags(settings: AnalyticsSettings | undefined): HeadTag[] {
  if (settings?.provider !== "cloudflare" || !settings.token) return [];
  const src = `https://${CLOUDFLARE_HOSTS.script}/beacon.min.js`;
  return [
    {
      kind: "script",
      src,
      defer: true,
      data: { "data-cf-beacon": JSON.stringify({ token: settings.token }) },
    },
  ];
}
