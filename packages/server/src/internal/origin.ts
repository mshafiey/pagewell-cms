import { AppError } from "@pagewell/core";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const refused = () => new AppError("forbidden", "Cross-origin request refused");

/**
 * CSRF guard: a state-changing request must come from the admin origin. Browsers always send
 * `Origin` on such requests, so a missing header is refused too.
 */
export const sameOrigin = createMiddleware<ServerEnv>(async (c, next) => {
  const origin = c.req.header("origin");
  if (!SAFE_METHODS.has(c.req.method) && origin !== c.env.platform.config.adminOrigin) throw refused();
  await next();
});

/**
 * For machine endpoints (`/mcp`, OAuth): their clients send no `Origin`, a browser always does. A page
 * on another origin (DNS rebinding, a stolen token pasted into a site) is refused before any token is read.
 */
export const noForeignOrigin = createMiddleware<ServerEnv>(async (c, next) => {
  const origin = c.req.header("origin");
  if (origin !== undefined && origin !== c.env.platform.config.adminOrigin) throw refused();
  await next();
});
