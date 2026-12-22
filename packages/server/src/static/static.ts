import type { Assets } from "@pagewell/core/ports";
import { contentType, serveAdmin } from "./admin.js";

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

/**
 * What the adapter serves before the Pagewell server: the admin app at `/admin` from `admin` (its
 * built files); the page scripts, the site's icon and the self-hosted fonts from `assets`. Null for
 * every other request. `captchaHosts` go into the admin page CSP.
 */
export async function serveStatic(
  request: Request,
  assets: Assets,
  admin: Assets | null = null,
  options: { captchaHosts?: readonly string[] } = {},
): Promise<Response | null> {
  if (request.method !== "GET" && request.method !== "HEAD") return null;
  const path = new URL(request.url).pathname;
  const adminFile = await serveAdmin(path, request.method === "HEAD", admin, options.captchaHosts);
  if (adminFile) return adminFile;
  const found = staticFile(path);
  if (!found) return null;
  const bytes = await assets.read(found.file);
  if (!bytes) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  return new Response(request.method === "HEAD" ? null : bytes, {
    headers: { ...SAFE_FILE, "content-type": contentType(found.file), "cache-control": found.cache },
  });
}
