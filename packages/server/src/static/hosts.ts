import { type CoreConfig, hasOwnAdminAddress } from "@pagewell/core/ports";

// Which address a request came to, when the admin has one of its own (ADR 0100): `admin.example.com` has the
// admin, its API and MCP; the site's address has the website and sends old admin addresses on.

type Config = Pick<CoreConfig, "adminOrigin" | "siteOrigin">;

/** What the Pagewell server answers on the admin's address. Everything else there is a screen or a file. */
const SERVER = /^\/(?:api\/|media\/.|mcp$|oauth\/(?:register|token)$|\.well-known\/|upload\/|preview\/)/;
/** Paths of the admin side on the site's address, from the time when both had one address. */
const MOVED = /^\/(?:mcp$|oauth\/|\.well-known\/oauth-|upload\/|preview\/)/;
const ADMIN = /^\/admin(?=\/|$)/;

const moved = (location: string) =>
  new Response(null, { status: 308, headers: { location, "cache-control": "no-store" } });

export type Place = "one-address" | "admin" | "admin-server" | "site";

/** Where the request belongs, or the answer that sends it to the right address. The target is never from the request. */
export function placeOf(url: URL, config: Config): Place | Response {
  if (!hasOwnAdminAddress(config)) return "one-address";
  const { pathname, search } = url;
  const screen = ADMIN.test(pathname) ? pathname.replace(ADMIN, "") || "/" : null;
  if (screen) return moved(config.adminOrigin + screen + search);
  // The host only: behind a reverse proxy the request itself is plain http.
  if (url.host === new URL(config.adminOrigin).host) return SERVER.test(pathname) ? "admin-server" : "admin";
  if (MOVED.test(pathname)) return moved(config.adminOrigin + pathname + search);
  // The API needs the session cookie, which only the admin's address has.
  return pathname.startsWith("/api/admin/") ? new Response("Not found", { status: 404 }) : "site";
}
