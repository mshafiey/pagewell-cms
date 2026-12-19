import { createDeps, readThemePreviewToken } from "@pagewell/core";
import { PREVIEW_PATH } from "@pagewell/schemas";
import { Hono } from "hono";
import type { ServerEnv } from "../env.js";
import { drawThemePage } from "../site/preview.js";

// The private theme preview link of `preview_theme`: one page drawn with the theme draft. The signed
// token is the key (one hour). Nothing runs in the page (CSP `sandbox`), and no one can frame it.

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
    "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; font-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'; sandbox",
};

const answer = (body: string, status = 200) => new Response(body, { status, headers: HEADERS });

/** `GET /preview/theme/:token[?path=/<locale>/about/]`: the drawn page, or 404 for a wrong or old link. */
export const previewRoutes: Hono<ServerEnv> = new Hono<ServerEnv>().get("/theme/:token", async (c) => {
  const deps = createDeps(c.env.platform, crypto.randomUUID());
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
