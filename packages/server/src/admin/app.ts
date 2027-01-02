import { AppError, createDeps, readSiteVersion } from "@pagewell/core";
import { attachPluginHooks, type PluginRegistry } from "@pagewell/core/plugins";
import { createMcpServer, type McpOptions } from "@pagewell/mcp";
import { GUEST_NOTE_MAX, MAX_MEDIA_BYTES } from "@pagewell/schemas";
import { type Context, Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";
import { notFound, onError } from "../internal/errors.js";
import { serveMediaFile } from "../internal/media-file.js";
import { noForeignOrigin, sameOrigin } from "../internal/origin.js";
import { authKey, rateLimit } from "../internal/rate-limit.js";
import { requestContext } from "../internal/request-context.js";
import { apiHeaders, fallbackApiHeaders } from "../internal/security-headers.js";
import { mcpRender } from "../site/mcp-render.js";
import { drawThemePage } from "../site/theme-preview.js";
import { accountRoutes } from "./account.routes.js";
import { answerRoutes } from "./answer.routes.js";
import { loginRoutes } from "./login.routes.js";
import { mcpRoutes, mcpToken } from "./mcp.routes.js";
import { mediaRoutes, UPLOAD_PATH } from "./media.routes.js";
import { oauthAdminRoutes, oauthMachineRoutes } from "./oauth.routes.js";
import { passkeyRoutes } from "./passkey.routes.js";
import { offPluginNames, pluginAdminRoutes, pluginMcpOptions } from "./plugins.routes.js";
import { pagesRoutes, postsRoutes } from "./posts.routes.js";
import { previewRoutes } from "./preview.routes.js";
import { previewLinksRoutes } from "./preview-links.routes.js";
import {
  aiNotesRoutes,
  approvalsRoutes,
  businessRoutes,
  messagesRoutes,
  proposalsRoutes,
} from "./review.routes.js";
import { auditRoutes, settingsRoutes, webhookRoutes } from "./settings.routes.js";
import { exportRoutes, sandboxRoutes, seoRoutes, siteDraftRoutes, siteSetupRoutes } from "./site.routes.js";
import { categoriesRoutes, menusRoutes, redirectsRoutes, tagsRoutes } from "./structure.routes.js";
import { uploadRoutes } from "./upload.routes.js";
import { usersRoutes } from "./users.routes.js";

/** The largest JSON body the admin API reads; checked before any parse. */
export const MAX_JSON_BYTES = 1024 * 1024;

const tooLarge = (): never => {
  throw new AppError("payload_too_large", "Request body too large");
};
const jsonLimit = bodyLimit({ maxSize: MAX_JSON_BYTES, onError: tooLarge });
// Raw file uploads get the media cap; the media service then applies the per-type limit.
const uploadLimit = bodyLimit({ maxSize: MAX_MEDIA_BYTES, onError: tooLarge });
/**
 * The largest guest answer form (ADR 0061): a note of `GUEST_NOTE_MAX` UTF-16 units is at most 3 UTF-8 bytes
 * per unit (a 4-byte character is 2 units), and form encoding writes each byte as `%XX`: 9 bytes per unit,
 * plus room for the field names and the decision.
 */
const MAX_ANSWER_BYTES = GUEST_NOTE_MAX * 3 * 3 + 1024;
const answerLimit = bodyLimit({ maxSize: MAX_ANSWER_BYTES, onError: tooLarge });
const isUpload = (c: Context<ServerEnv>) => c.req.method !== "GET" && UPLOAD_PATH.test(c.req.path);

export type AdminOptions = {
  /** The MCP server's tools and guides (plugins add theirs here); the page renderer defaults to the site's. */
  mcp?: McpOptions;
  /** The public site's address, for links the AI gives. Left out: the admin's host (one host). */
  siteOrigin?: string;
  /** The installed plugins (`createPluginRegistry`, once at start). Each stays off until an owner turns it on. */
  plugins?: PluginRegistry;
};

const ROUTES: readonly [string, Hono<ServerEnv>][] = [
  ["/api/admin/auth", loginRoutes],
  ["/api/admin/auth", accountRoutes],
  ["/api/admin/auth/passkey", passkeyRoutes],
  ["/api/admin/users", usersRoutes],
  ["/api/admin/settings", settingsRoutes],
  ["/api/admin/audit", auditRoutes],
  ["/api/admin/webhook", webhookRoutes],
  ["/api/admin/posts", postsRoutes],
  ["/api/admin/pages", pagesRoutes],
  ["/api/admin/categories", categoriesRoutes],
  ["/api/admin/tags", tagsRoutes],
  ["/api/admin/menus", menusRoutes],
  ["/api/admin/redirects", redirectsRoutes],
  ["/api/admin/media", mediaRoutes],
  ["/api/admin/messages", messagesRoutes],
  ["/api/admin/approvals", approvalsRoutes],
  ["/api/admin/proposals", proposalsRoutes],
  ["/api/admin/business", businessRoutes],
  ["/api/admin/ai-notes", aiNotesRoutes],
  ["/api/admin/site-draft", siteDraftRoutes],
  ["/api/admin/seo", seoRoutes],
  ["/api/admin/export", exportRoutes],
  ["/api/admin/oauth", oauthAdminRoutes],
];

/**
 * Pages and files with their own headers, mounted before the API headers: media files, upload,
 * preview and answer links. The links' errors still get the API headers.
 */
function ownHeaderRoutes(app: Hono<ServerEnv>, plugins: PluginRegistry, siteOrigin?: string) {
  // These links build their own deps (no request context); plugin hooks join their bus too.
  const linkDeps = createMiddleware<ServerEnv>(async (c, next) => {
    const deps = createDeps(c.env.platform, crypto.randomUUID());
    attachPluginHooks(plugins, deps);
    c.set("deps", deps);
    await next();
  });
  // Images in admin pages (admin CSP `img-src 'self'`): the same files the public site serves openly.
  app.on(["GET", "HEAD"], "/media/*", async (c, next) => {
    const file = await serveMediaFile(c.env.platform.storage, new URL(c.req.url).pathname, c.req.method);
    if (file) return file;
    await next();
  });
  app.use("/upload/*", fallbackApiHeaders, rateLimit("open"), linkDeps);
  app.post("/upload/*", sameOrigin, uploadLimit);
  app.route("/upload", uploadRoutes);
  app.use("/preview/*", fallbackApiHeaders, rateLimit("open"), linkDeps);
  app.post("/preview/answer/*", sameOrigin, answerLimit);
  app.route("/preview/answer", answerRoutes);
  app.route("/preview", previewRoutes(plugins, siteOrigin));
}

/**
 * The admin side of a site: the admin API under `/api/admin`, MCP at `/mcp`, OAuth for AI apps,
 * upload links and media files. Built once; the platform comes with each request (ADR 0025). Every API
 * request gets the API headers, a request id, a per-address count and a body cap before anything else;
 * every state change needs the admin origin. Sessions and roles are checked per route and in the services.
 */
export function createAdminApp(options: AdminOptions = {}) {
  const plugins = options.plugins ?? [];
  const render: typeof mcpRender = {
    ...mcpRender,
    drawThemePage: (deps, theme, path) => drawThemePage(deps, theme, path, plugins),
  };
  const mcp = createMcpServer({ render, ...pluginMcpOptions(plugins, options.mcp) });
  const app = new Hono<ServerEnv>();
  ownHeaderRoutes(app, plugins, options.siteOrigin);
  app.use("*", apiHeaders, requestContext);
  // Plugin hooks join each request's bus; they read the on/off state only when one of their events fires.
  if (plugins.length) {
    app.use("*", async (c, next) => {
      attachPluginHooks(plugins, c.get("deps"));
      await next();
    });
  }
  app.use("/api/admin/*", rateLimit("admin"));
  // Sign-in forms get a tighter count; reads (the session, the login settings) do not.
  const authLimit = rateLimit("auth", authKey);
  app.use("/api/admin/auth/*", (c, next) => (c.req.method === "GET" ? next() : authLimit(c, next)));
  app.use("/api/admin/*", (c, next) => (isUpload(c) ? uploadLimit : jsonLimit)(c, next));

  // Health answers before the origin check and reveals nothing.
  app.get("/api/admin/health", async (c) => {
    await readSiteVersion(c.get("deps"));
    return c.json({ status: "ok" });
  });
  app.use("/api/admin/*", sameOrigin);
  for (const [path, routes] of ROUTES) app.route(path, routes);
  app.route("/api/admin/site-setup", siteSetupRoutes(plugins));
  app.route("/api/admin/sandbox", sandboxRoutes(plugins));
  app.route("/api/admin/preview-links", previewLinksRoutes(plugins));
  app.route("/api/admin/plugins", pluginAdminRoutes(plugins));

  // AI apps: OAuth is their only lock.
  app.use("/oauth/*", rateLimit("open"));
  app.use("/oauth/token", noForeignOrigin);
  app.use("/oauth/register", noForeignOrigin);
  app.use("/.well-known/*", rateLimit("open"));
  app.route("/", oauthMachineRoutes);
  // One shared count per connected app and person, after the token; no per-address count before it, so
  // the open limit never caps a busy AI app below its own.
  const mcpLimit = rateLimit("mcp", (c) => {
    const actor = c.get("actor");
    return `${actor.userId}:${actor.type === "ai" ? actor.clientId : ""}`;
  });
  app.use("/mcp", noForeignOrigin, mcpToken, mcpLimit, jsonLimit);
  app.route(
    "/mcp",
    mcpRoutes(mcp, options.siteOrigin, (deps) => offPluginNames(plugins, deps)),
  );

  app.notFound(notFound);
  app.onError(onError);
  return app;
}
