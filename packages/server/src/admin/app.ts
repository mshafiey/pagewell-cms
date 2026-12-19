import { AppError, readSiteVersion } from "@pagewell/core";
import { Hono } from "hono";
import { bodyLimit } from "hono/body-limit";
import type { ServerEnv } from "../env.js";
import { notFound, onError } from "../internal/errors.js";
import { sameOrigin } from "../internal/origin.js";
import { rateLimit } from "../internal/rate-limit.js";
import { requestContext } from "../internal/request-context.js";
import { apiHeaders } from "../internal/security-headers.js";
import { accountRoutes } from "./account.routes.js";
import { loginRoutes } from "./login.routes.js";
import { passkeyRoutes } from "./passkey.routes.js";
import { auditRoutes, settingsRoutes } from "./settings.routes.js";
import { usersRoutes } from "./users.routes.js";

/** The largest JSON body the admin API reads; checked before any parse. */
export const MAX_JSON_BYTES = 1024 * 1024;

export const tooLarge = (): never => {
  throw new AppError("payload_too_large", "Request body too large");
};

/**
 * The admin API under `/api/admin`: sign-in, the person's account, people, settings and the audit log.
 * Built once; the platform comes with each request. Every request gets the API headers, a request id,
 * a per-address count and a body cap before anything else; every state change needs the admin origin.
 * The session and the role are checked per route and in the services.
 */
export function createAdminApp() {
  const app = new Hono<ServerEnv>();
  app.use("*", apiHeaders, requestContext);
  app.use("/api/admin/*", rateLimit("admin"));
  // Sign-in forms get a tighter count; reads (the session, the login settings) do not.
  const authLimit = rateLimit("auth");
  app.use("/api/admin/auth/*", (c, next) => (c.req.method === "GET" ? next() : authLimit(c, next)));
  app.use("/api/admin/*", bodyLimit({ maxSize: MAX_JSON_BYTES, onError: tooLarge }));

  // Health answers before the origin check and reveals nothing.
  app.get("/api/admin/health", async (c) => {
    await readSiteVersion(c.get("deps"));
    return c.json({ status: "ok" });
  });

  app.use("/api/admin/*", sameOrigin);
  app.route("/api/admin/auth", loginRoutes);
  app.route("/api/admin/auth", accountRoutes);
  app.route("/api/admin/auth/passkey", passkeyRoutes);
  app.route("/api/admin/users", usersRoutes);
  app.route("/api/admin/settings", settingsRoutes);
  app.route("/api/admin/audit", auditRoutes);

  app.notFound(notFound);
  app.onError(onError);
  return app;
}
