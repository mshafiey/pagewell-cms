import { AppError, createLogger, createPublicDeps, toErrorResponse } from "@pagewell/core/public";
import type { Context } from "hono";
import { createMiddleware } from "hono/factory";
import { HTTPException } from "hono/http-exception";
import { secureHeaders } from "hono/secure-headers";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { PublicEnv } from "../env.js";

// What the public app's two parts (the JSON API and the live pages) share.

/** JSON only, never a page. No `includeSubDomains`: the owner's other hosts are theirs. */
export const apiHeaders = secureHeaders({
  contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] },
  strictTransportSecurity: "max-age=63072000",
  xFrameOptions: "DENY",
});

/** Per request: a fresh id and the public services (no hooks, no admin services). */
export const withDeps = createMiddleware<PublicEnv>(async (c, next) => {
  const requestId = crypto.randomUUID();
  c.set("requestId", requestId);
  c.set("deps", createPublicDeps(c.env.platform, requestId));
  await next();
});

/** A safe answer: JSON for the API, a short text for a page. A 5xx is logged, never shown. */
export function onError(err: Error, c: Context<PublicEnv>) {
  const known =
    err instanceof HTTPException && err.status < 500 ? new AppError("validation", "Invalid input") : err;
  const { status, body } = toErrorResponse(known);
  if (status >= 500) {
    const log = c.get("deps")?.log ?? createLogger(c.get("requestId") ?? "none", c.env.platform.log);
    log.error("request failed", { error: err, method: c.req.method, path: c.req.path });
  }
  c.header("cache-control", "no-store");
  if (c.req.path.startsWith("/api/")) return c.json(body, status as ContentfulStatusCode);
  return c.text(status >= 500 ? "Something went wrong" : "Not found", status as ContentfulStatusCode);
}
