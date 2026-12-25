import type { Assets, CoreConfig } from "@pagewell/core/ports";
import { contentType, serveAdmin, serveAdminApp } from "./admin.js";
import { placeOf } from "./hosts.js";

const FILE = /^\/((?:ui|forms)\.js|favicon\.svg|fonts\/[a-z0-9-]{1,64}\.woff2)$/;

const SAFE_FILE = {
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
};

/** The asset file of a static path and its cache rule. */
function staticFile(path: string) {
  const file = FILE.exec(path)?.[1];
  if (!file) return null;
  // Scripts and the icon keep their names, so browsers check again after an hour.
  const age = file.startsWith("fonts/") ? 604800 : 3600;
  return { file, cache: `public, max-age=${age}` };
}

const APP_FILE = /^\/(app-pages\/[a-z][a-z0-9-]{0,30}\/[a-z][a-z0-9-]{0,40}\.(?:js|css))$/;

/** A file of an app's own admin page (ADR 0102). Its name stays, so it is checked again at every visit. */
const appPageFile = (path: string) => {
  const file = APP_FILE.exec(path)?.[1];
  return file ? { file, cache: "no-cache" } : null;
};

async function shippedFile(
  path: string,
  head: boolean,
  assets: Assets,
  isAdmin: boolean,
): Promise<Response | null> {
  const found = staticFile(path) ?? (isAdmin ? appPageFile(path) : null);
  if (!found) return null;
  const bytes = await assets.read(found.file);
  if (!bytes) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(head ? null : bytes, {
    headers: { ...SAFE_FILE, "content-type": contentType(found.file), "cache-control": found.cache },
  });
}

export type StaticOptions = {
  /** For the admin page's CSP. */
  captchaHosts?: readonly string[];
  /** The addresses of the site and its admin. Missing: one address for both. */
  config?: Pick<CoreConfig, "adminOrigin" | "siteOrigin">;
};

/**
 * What the adapter serves before the Pagewell server: the admin app from `admin` (its built files), at
 * `/admin` or at its own address; the page scripts, the site's icon and the self-hosted fonts from
 * `assets`; and the way from an old admin address to the new one. Null for every other request.
 */
export async function serveStatic(
  request: Request,
  assets: Assets,
  admin: Assets | null = null,
  { captchaHosts, config }: StaticOptions = {},
): Promise<Response | null> {
  const url = new URL(request.url);
  const place = config ? placeOf(url, config) : "one-address";
  if (place instanceof Response) return place;
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const head = request.method === "HEAD";
  if (place === "one-address") {
    const adminFile = await serveAdmin(url.pathname, head, admin, captchaHosts);
    if (adminFile) return adminFile;
  }
  const file = await shippedFile(url.pathname, head, assets, place !== "site");
  if (file || place !== "admin") return file;
  return serveAdminApp(url.pathname.slice(1), head, admin, captchaHosts, config?.siteOrigin);
}
