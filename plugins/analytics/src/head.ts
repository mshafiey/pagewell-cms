import { type HeadTag, pluginScriptPath } from "@pagewell/plugin-sdk";
import { CLOUDFLARE } from "./hosts.js";
import type { AnalyticsSettings } from "./settings.js";

/** The app's id, and the name of the script file that asks for consent. */
export const APP_ID = "analytics";
export const CONSENT_FILE = "consent";

/**
 * The tag for live pages. Cloudflare's counter is one script file that reads the site token from a
 * `data-` attribute. For Google the page loads only our own script; that one asks the visitor first.
 */
export function counterTags({ provider, token, measurementId }: AnalyticsSettings): HeadTag[] {
  if (provider === "cloudflare" && token) {
    const data = { "data-cf-beacon": JSON.stringify({ token }) };
    return [{ kind: "script", src: `https://${CLOUDFLARE.script}/beacon.min.js`, defer: true, data }];
  }
  if (provider === "ga4" && measurementId) {
    const data = { "data-measurement-id": measurementId };
    return [{ kind: "script", src: pluginScriptPath(APP_ID, CONSENT_FILE), defer: true, data }];
  }
  return [];
}
