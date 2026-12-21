import { AppError, createLogger, ERROR_STATUS, type ErrorCode, toErrorResponse } from "@pagewell/core";
import type { Context } from "hono";
import { HTTPException } from "hono/http-exception";
import type { ContentfulStatusCode } from "hono/utils/http-status";
import type { ServerEnv } from "../env.js";

// Hono's own errors (malformed JSON, a body over the limit) carry only a status: map it back to a code.
// An unmapped 4xx (405, 415, ...) stays a client error, so it is never logged as a server failure.
function fromHttpException(err: HTTPException): AppError {
  const entry = Object.entries(ERROR_STATUS).find(([, status]) => status === err.status);
  const code = (entry?.[0] ?? (err.status < 500 ? "validation" : "internal")) as ErrorCode;
  return new AppError(code, code === "validation" ? "Invalid input" : "Request failed");
}

function send(c: Context<ServerEnv>, err: unknown) {
  const { status, body } = toErrorResponse(err);
  return { status, response: c.json(body, status as ContentfulStatusCode) };
}

// Upload, theme preview and guest preview links carry their key in the path: the log gets the route, never the key.
const SIGNED_LINK = /^\/(upload|preview\/theme|preview\/draft|preview\/answer)\/[^/]+/;
const loggedPath = (path: string) => path.replace(SIGNED_LINK, "/$1/:token");

// Refused sign-ins, missing sessions, failed permission and origin checks, rate limits.
const REFUSED = new Set([401, 403, 429]);

/**
 * The error handler: a safe JSON body (see `toErrorResponse`). A 5xx is logged as an error; a refused
 * request as one warning line (status, method, path without a link's key, the signed-in user id if
 * any; never the body).
 */
export function onError(err: Error, c: Context<ServerEnv>) {
  const { status, response } = send(c, err instanceof HTTPException ? fromHttpException(err) : err);
  if (status >= 500 || REFUSED.has(status)) {
    const log = c.get("deps")?.log ?? createLogger(c.get("requestId") ?? "none", c.env.platform.log);
    const where = { method: c.req.method, path: loggedPath(c.req.path) };
    if (status >= 500) log.error("request failed", { error: err, ...where });
    else log.warn("request refused", { status, userId: c.get("actor")?.userId, ...where });
  }
  return response;
}

export function notFound(c: Context<ServerEnv>) {
  return send(c, new AppError("not_found", "Not found")).response;
}
