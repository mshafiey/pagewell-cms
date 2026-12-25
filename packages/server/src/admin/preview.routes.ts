import { readThemePreviewToken } from "@pagewell/core";
import type { PluginRegistry } from "@pagewell/core/plugins";
import { PREVIEW_PATH } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { drawGuestPreview } from "../site/guest-preview.js";
import { drawThemePage } from "../site/preview.js";

// Private preview links: the theme preview of `preview_theme` (one page drawn with the theme draft, a
// signed token, one hour) and guest previews (one draft, a stored secret, ADR 0041). Nothing runs in the
// page (CSP `sandbox` without `allow-scripts`), and no one can frame it. It keeps its own origin
// (`allow-same-origin`): else the browser refuses the photos, which only pages of the same site may show.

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

/** `GET /preview/theme/:token[?path=/<locale>/about/]`: the drawn page, or 404 for a wrong or old link. */
export const previewRoutes = (plugins: PluginRegistry): Hono<ServerEnv> =>
  new Hono<ServerEnv>()
    .get("/draft/:token", async (c) => {
      const deps = c.get("deps");
      try {
        const html = await drawGuestPreview(deps, c.req.param("token"), plugins);
        return html === null ? guestAnswer(GUEST_NOT_FOUND, 404) : guestAnswer(html);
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
      const asked = c.req.query("path");
      const path = asked && PREVIEW_PATH.test(asked) ? asked : read.path;
      try {
        return answer(await drawThemePage(deps, read.theme, path));
      } catch (e) {
        // A theme that cannot draw this page: a plain answer with these headers, not the JSON error.
        deps.log.warn("theme preview failed", { reason: e instanceof Error ? e.message : "unknown" });
        return answer("This page cannot be shown with the theme yet.", 500);
      }
    });
