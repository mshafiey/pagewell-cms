import type { Actor, CurrentSession, Deps } from "@pagewell/core";
import type { Platform } from "@pagewell/core/ports";
import type { PublicDeps } from "@pagewell/core/public";

/**
 * What the adapter hands to each request. The apps are built once; the platform comes per request,
 * so an adapter whose ports belong to one request (a Worker's `waitUntil`) can pass them.
 */
export type RequestInfo = {
  platform: Platform;
  /**
   * The caller's address, found by the adapter (socket address, or a proxy header it trusts).
   * Missing: sign-in is refused and every other caller shares one rate-limit key.
   */
  clientIp?: string;
};

/** Hono's environment for every route: the request info and the values middleware sets. */
export type ServerEnv = {
  Bindings: RequestInfo;
  Variables: {
    requestId: string;
    deps: Deps;
    /** Set by `requireSession` on admin routes. */
    session: CurrentSession;
    /** Set by `requireSession` (a person) or the MCP token check (an AI app). */
    actor: Actor;
  };
};

/** Hono's environment of the public site: published rows only, no session, no hooks. */
export type PublicEnv = {
  Bindings: RequestInfo;
  Variables: {
    requestId: string;
    deps: PublicDeps;
    /** The site's configured origin, for absolute links and origin checks; never the `Host` header. */
    siteOrigin: string;
  };
};
