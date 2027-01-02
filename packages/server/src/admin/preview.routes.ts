import { readThemePreviewToken } from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { siteOriginOf } from "../public/context.js";
import { drawGuestPreview } from "../site/guest-preview.js";
import { canPreview, linksToPreview, linksToSite } from "../site/preview-links.js";
import { drawThemePage } from "../site/theme-preview.js";

// Private preview links: the theme preview of `preview_theme` (one page drawn with the theme draft, a
// signed token, one hour) and guest previews (one draft, a stored secret, ADR 0041). Nothing runs in the
// page (CSP `sandbox`), and no one can frame it. Without `allow-same-origin` its photos do not load.

const HEADERS = {
  "content-type": "text/html; charset=utf-8",
  "cache-control": "no-store",
  "x-robots-tag": "noindex",
  "referrer-policy": "no-referrer",
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "cross-origin-opener-policy": "same-origin",
  "strict-transport-security": "max-age=63072000",
  "content-security-policy":
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox allow-same-origin",
};

const answer = (body: string, status = 200) => new Response(body, { status, headers: HEADERS });

// A guest preview is never stored by any cache, never indexed and never named in a referrer.
const GUEST_HEADERS = {
  ...HEADERS,
  "cache-control": "private, no-store",
  "x-robots-tag": "noindex, nofollow",
};
const guestAnswer = (body: string, status = 200) => new Response(body, { status, headers: GUEST_HEADERS });
/** One answer for every failure (malformed, unknown, ended, revoked, published, deleted): no hint which. */
const GUEST_NOT_FOUND = "Not found";

const NOT_IN_PREVIEW = `<!doctype html><html lang="en"><meta charset="utf-8"><title>Preview</title>
<p>This address is not part of the preview. <a href="?">Back to the preview</a></p></html>`;

const adminOriginOf = (config: { adminOrigin: string }) => new URL(config.adminOrigin).origin;

/**
 * `GET /preview/theme/:token[?path=/<locale>/about/]`: the drawn page, or 404 for a wrong or old link. The links of a
 * page stay in its preview. A guest preview shows one draft only, so its links go to the public site.
 */
export const previewRoutes = (plugins: PluginRegistry, siteOrigin?: string): Hono<ServerEnv> =>
  new Hono<ServerEnv>()
    .get("/draft/:token", async (c) => {
      const deps = c.get("deps");
      try {
        const html = await drawGuestPreview(deps, c.req.param("token"), plugins);
        if (html === null) return guestAnswer(GUEST_NOT_FOUND, 404);
        const site = siteOriginOf(siteOrigin, deps.config);
        return guestAnswer(linksToSite(html, adminOriginOf(deps.config), site));
      } catch {
        // Neither the secret nor any draft text goes to the log.
        deps.log.warn("guest preview failed");
        return guestAnswer("This preview cannot be shown right now.", 500);
      }
    })
    .get("/theme/:token", async (c) => {
      const deps = c.get("deps");
      const read = await readThemePreviewToken(deps, deps.config.authSecret, c.req.param("token"));
      if (!read?.theme) return answer("This preview link has run out. Ask your AI for a new one.", 404);
      const path = c.req.query("path") || read.path;
      if (!canPreview(path)) return answer(NOT_IN_PREVIEW, 404);
      try {
        const html = await drawThemePage(deps, read.theme, path, plugins);
        const site = siteOriginOf(siteOrigin, deps.config);
        return answer(linksToPreview(html, path, [adminOriginOf(deps.config), site]));
      } catch (e) {
        // A theme that cannot draw this page: a plain answer with these headers, not the JSON error.
        deps.log.warn("theme preview failed", { reason: e instanceof Error ? e.message : "unknown" });
        return answer("This page cannot be shown with the theme yet.", 500);
      }
    });
