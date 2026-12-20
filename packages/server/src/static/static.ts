import type { Assets } from "@pagewell/core/ports";
import { serveAdmin } from "./admin.js";

const FONT = /^\/fonts\/([a-z0-9-]{1,64}\.woff2)$/;
// Page scripts keep their name across versions, so browsers check again after an hour.
const SCRIPT_CACHE = "public, max-age=3600";
const FONT_CACHE = "public, max-age=604800";

const SAFE_FILE = {
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
};

/** The asset file and its headers for a static path, or null when the path is not one. */
function staticFile(path: string): { file: string; type: string; cache: string } | null {
  if (path === "/ui.js" || path === "/forms.js") {
    return { file: path.slice(1), type: "text/javascript; charset=utf-8", cache: SCRIPT_CACHE };
  }
  const font = FONT.exec(path);
  return font ? { file: `fonts/${font[1]}`, type: "font/woff2", cache: FONT_CACHE } : null;
}

/**
 * What the adapter serves before the Pagewell server: the admin app at `/admin` from `admin` (its
 * built files), the page scripts (`/ui.js`, `/forms.js`) and the self-hosted fonts (`/fonts/*.woff2`)
 * from `assets`. Null for every other request. `captchaHosts` go into the admin page CSP.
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
    headers: { ...SAFE_FILE, "content-type": found.type, "cache-control": found.cache },
  });
}
