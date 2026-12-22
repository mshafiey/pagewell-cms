import { AppError, type PluginRegistry, pluginHeadHosts, pluginScript } from "@pagewell/core/public";
import { Hono } from "hono";
import type { PublicEnv } from "../env.js";
import { serveMediaFile } from "../internal/media-file.js";
import { publicApi } from "./api.js";
import { apiHeaders, onError, withDeps } from "./context.js";
import { pageCsp } from "./headers.js";
import { pluginPublicRoutes } from "./plugins.js";
import { publishedFeedApi } from "./published-feed.js";
import { liveRoutes } from "./routes.js";

export type PublicOptions = {
  /** Origins the captcha widget loads its script and frame from (e.g. `https://captcha.example`). */
  captchaHosts?: readonly string[];
  /** The public site's origin (`https://example.com`). Missing: the admin origin, as on one host. */
  siteOrigin?: string;
  /** The installed plugins; their visitor reads are served at `/api/public/plugins/<id>`. */
  plugins?: PluginRegistry;
};

const SCRIPT_HEADERS = {
  "content-type": "text/javascript; charset=utf-8",
  "cache-control": "public, max-age=3600",
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
};

/**
 * The public site: live pages, feeds, media files and the public JSON API. Reads published rows
 * only, through `@pagewell/core/public` (a lint rule keeps it so). Built once; the platform comes
 * with each request.
 */
export function createPublicApp(options: PublicOptions = {}): Hono<PublicEnv> {
  const app = new Hono<PublicEnv>();
  // Media files come first: they carry their own file headers and need no database.
  app.on(["GET", "HEAD"], "/media/*", async (c) => {
    const file = await serveMediaFile(c.env.platform.storage, new URL(c.req.url).pathname, c.req.method);
    return file ?? c.text("Not found", 404, { "cache-control": "no-store" });
  });
  // Plugins' own page scripts (ADR 0081): fixed code, so no database, and no visitor's rate limit is used.
  app.on(["GET", "HEAD"], "/api/public/plugins/:id/scripts/:file{[a-z0-9-]+\\.js}", (c) => {
    const code = pluginScript(options.plugins ?? [], c.req.path);
    return code === null
      ? c.text("Not found", 404, { "cache-control": "no-store" })
      : c.body(code, 200, SCRIPT_HEADERS);
  });
  app.use("/api/*", apiHeaders, withDeps(options.siteOrigin));
  app.route("/api/public/plugins", pluginPublicRoutes(options.plugins ?? []));
  app.route("/api/public/feed", publishedFeedApi(options.plugins ?? []));
  app.route("/api/public", publicApi);
  app.all("/api/*", () => {
    throw new AppError("not_found", "Not found");
  });
  // Everything else is a page or a feed: its own app, so its 404 page and headers stay its own.
  const live = liveRoutes(
    pageCsp(options.captchaHosts, pluginHeadHosts(options.plugins ?? [])),
    options.siteOrigin,
    options.plugins,
  );
  app.all("*", (c) => live.fetch(c.req.raw, c.env));
  app.onError(onError);
  return app;
}
