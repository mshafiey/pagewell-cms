import type { Assets } from "@pagewell/core/ports";

const ADMIN = /^\/admin(?:\/(.*))?$/;
// The build's own files: flat, hashed names like `main-AB12.js`. Anything else is an app route.
const FILE = /^[a-z0-9][a-z0-9_-]*\.(?:js|css|svg|ico|png|txt)$/i;
const TYPES: Record<string, string> = {
  js: "text/javascript; charset=utf-8",
  css: "text/css; charset=utf-8",
  svg: "image/svg+xml",
  ico: "image/x-icon",
  png: "image/png",
  txt: "text/plain; charset=utf-8",
  woff2: "font/woff2",
};

/** The content type of a shipped file, by the end of its name. */
export function contentType(file: string): string {
  return TYPES[file.slice(file.lastIndexOf(".") + 1).toLowerCase()] ?? "application/octet-stream";
}

const SAFE = {
  "x-content-type-options": "nosniff",
  "cross-origin-resource-policy": "same-origin",
  "referrer-policy": "no-referrer",
};

/**
 * The admin page may run only its own scripts and talk only to its own origin. Angular adds component
 * styles as `<style>` elements, so styles need `'unsafe-inline'`; scripts never do. `captchaHosts`
 * (the captcha provider's origin, for the sign-in widget) may load scripts and frames.
 */
export function adminCsp(captchaHosts: readonly string[] = []): string {
  const hosts = captchaHosts.map((host) => ` ${host}`).join("");
  return [
    "default-src 'self'",
    `script-src 'self'${hosts}`,
    "style-src 'self' 'unsafe-inline'",
    "img-src 'self' data: blob:",
    "connect-src 'self'",
    `frame-src 'self'${hosts}`,
    "object-src 'none'",
    "base-uri 'self'",
    "form-action 'self'",
    "frame-ancestors 'none'",
  ].join("; ");
}

const PAGE_HEADERS = {
  ...SAFE,
  "content-type": "text/html; charset=utf-8",
  "x-frame-options": "DENY",
  // The page names the current build's files, so it is checked again on every visit.
  "cache-control": "no-cache",
  "x-robots-tag": "noindex",
};

// Without the built admin, `/admin` says so instead of a blank 404.
const PLACEHOLDER =
  "<!doctype html><meta charset=utf-8><title>Pagewell admin</title>" +
  "<p>The admin app is not installed. The admin API answers at /api/admin.</p>";

function placeholder(head: boolean): Response {
  const csp = "default-src 'none'; frame-ancestors 'none'";
  return new Response(head ? null : PLACEHOLDER, {
    headers: { ...PAGE_HEADERS, "content-security-policy": csp, "cache-control": "no-store" },
  });
}

async function serveFile(name: string, files: Assets, head: boolean): Promise<Response> {
  const bytes = FILE.test(name) && (await files.read(name));
  if (!bytes) return new Response("Not found", { status: 404, headers: { "cache-control": "no-store" } });
  // Hashed names change with every build, so the files never need checking again.
  return new Response(head ? null : bytes, {
    headers: {
      ...SAFE,
      "content-type": contentType(name),
      "cache-control": "public, max-age=31536000, immutable",
    },
  });
}

const BASE = '<base href="/admin/">';

/** The admin's page for an address of its own: its screens start at `/`, and it knows the website's address. */
const ownAddressPage = (page: ArrayBuffer | Uint8Array, siteOrigin: string): string =>
  new TextDecoder()
    .decode(page)
    .replace(BASE, () => `<base href="/"><meta name="pw-site" content="${new URL(siteOrigin).origin}">`);

/** A file or a screen of the admin app. `path` without what comes before it. `siteOrigin`: the admin has its own address. */
export async function serveAdminApp(
  path: string,
  head: boolean,
  files: Assets | null,
  captchaHosts: readonly string[] = [],
  siteOrigin?: string,
): Promise<Response> {
  const last = path.slice(path.lastIndexOf("/") + 1);
  if (last.includes(".")) return files ? serveFile(path, files, head) : placeholder(head);
  const page = files && (await files.read("index.html"));
  if (!page) return placeholder(head);
  return new Response(head ? null : siteOrigin ? ownAddressPage(page, siteOrigin) : page, {
    headers: { ...PAGE_HEADERS, "content-security-policy": adminCsp(captchaHosts) },
  });
}

/**
 * The admin app at `/admin/*`: its built files by name, and `index.html` for every app route (the
 * app routes in the browser). `/admin` moves to `/admin/`. Null for paths outside `/admin`.
 */
export async function serveAdmin(
  path: string,
  head: boolean,
  files: Assets | null,
  captchaHosts: readonly string[] = [],
): Promise<Response | null> {
  const match = ADMIN.exec(path);
  if (!match) return null;
  if (match[1] === undefined) return new Response(null, { status: 308, headers: { location: "/admin/" } });
  return serveAdminApp(match[1], head, files, captchaHosts);
}
