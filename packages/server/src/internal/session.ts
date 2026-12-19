import { AppError, createSession, getSession, type LoginMethod } from "@pagewell/core";
import type { SecurityNotice } from "@pagewell/schemas";
import type { Context } from "hono";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { createMiddleware } from "hono/factory";
import type { ServerEnv } from "../env.js";

// `__Host-` makes the browser require Secure, Path=/ and no Domain, so no subdomain can set or read it.
// Plain `http://` (local development only) cannot carry a Secure cookie, so it gets a plain name there.
const SECURE_NAME = "__Host-pw_session";
const LOCAL_NAME = "pw_session";

/** The session cookie's name and flags for this site: HttpOnly, SameSite=Strict, Secure on https. */
export function sessionCookie(adminOrigin: string) {
  const secure = adminOrigin.startsWith("https://");
  const options = { httpOnly: true, secure, sameSite: "Strict", path: "/" } as const;
  return { name: secure ? SECURE_NAME : LOCAL_NAME, options };
}

const cookieOf = (c: Context<ServerEnv>) => sessionCookie(c.env.platform.config.adminOrigin);

/** The people's lock: a valid session cookie. Sets `session` and the person as `actor`. */
export const requireSession = createMiddleware<ServerEnv>(async (c, next) => {
  const token = getCookie(c, cookieOf(c).name);
  if (!token) throw new AppError("unauthenticated", "Sign in required");
  const session = await getSession(c.get("deps"), token);
  c.set("session", session);
  c.set("actor", { type: "user", userId: session.userId, role: session.role });
  await next();
});

/**
 * After a passed sign-in factor: a new session (the old cookie's session is revoked in the same batch)
 * and its cookie, which lives as long as the session. Returns the one-time security notice, if any.
 */
export async function startSession(
  c: Context<ServerEnv>,
  userId: string,
  method: LoginMethod,
): Promise<SecurityNotice | null> {
  const cookie = cookieOf(c);
  const meta = { method, ip: c.env.clientIp, userAgent: c.req.header("user-agent") };
  const old = getCookie(c, cookie.name);
  const { token, expiresAt, notice } = await createSession(c.get("deps"), userId, meta, old);
  setCookie(c, cookie.name, token, { ...cookie.options, expires: new Date(expiresAt) });
  return notice;
}

export function clearSessionCookie(c: Context<ServerEnv>) {
  const cookie = cookieOf(c);
  deleteCookie(c, cookie.name, cookie.options);
}
