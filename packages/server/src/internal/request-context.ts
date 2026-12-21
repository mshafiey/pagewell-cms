import { createDeps, registerSearchIndex, registerSiteVersion, registerWebhookOutbox } from "@pagewell/core";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";

/**
 * Per admin request: a fresh request id (never taken from the client) and `deps` built once, with
 * the listeners that keep the search index and the live-site version current and fill the webhook outbox. Admin answers are
 * private, so they are never stored by a cache.
 */
export const requestContext = createMiddleware<ServerEnv>(async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  const deps = createDeps(c.env.platform, requestId);
  registerSearchIndex(deps);
  registerSiteVersion(deps);
  registerWebhookOutbox(deps);
  c.set("deps", deps);
  c.header("x-request-id", requestId);
  c.header("cache-control", "no-store");
  await next();
});
