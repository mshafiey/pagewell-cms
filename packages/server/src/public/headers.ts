import { EMBED_FRAME_HOSTS } from "@pagewell/schemas";
import { createMiddleware } from "hono/factory";
import type { PublicEnv } from "../env.js";

// The headers of live pages and feeds. Strict by default: scripts only from the site itself (the
// page's own small scripts) and the captcha provider the adapter names. Never `unsafe-inline` for
// scripts; inline styles carry the site's look variables.

const policy = (d: Record<string, readonly string[]>) =>
  Object.entries(d)
    .map(([name, sources]) => [name, ...sources].join(" "))
    .join("; ");

/** Hosts the installed plugins' head tags load scripts from and send to (`pluginHeadHosts`). */
export type PluginHosts = { script: readonly string[]; connect: readonly string[] };

const https = (hosts: readonly string[]) => hosts.map((h) => `https://${h}`);

/**
 * The page CSP; `captchaHosts` (e.g. the captcha provider's origin) may load scripts and frames, and
 * the installed plugins' declared hosts may load scripts and take their requests (ADR 0038).
 */
export function pageCsp(
  captchaHosts: readonly string[] = [],
  plugins: PluginHosts = { script: [], connect: [] },
): string {
  return policy({
    "default-src": ["'self'"],
    "script-src": ["'self'", ...captchaHosts, ...https(plugins.script)],
    "style-src": ["'self'", "'unsafe-inline'"],
    "img-src": ["'self'", "data:"],
    "font-src": ["'self'"],
    "connect-src": ["'self'", ...https(plugins.connect)],
    "object-src": ["'none'"],
    "base-uri": ["'none'"],
    "form-action": ["'self'"],
    "frame-ancestors": ["'none'"],
    // The only frames a page may hold: the players of the embed services (click to load) and the captcha.
    "frame-src": [...EMBED_FRAME_HOSTS, ...captchaHosts],
  });
}

/** Every page answer, also one from the page cache. No `includeSubDomains`: the owner's other hosts are theirs. */
export const pageHeaders = (csp: string) =>
  createMiddleware<PublicEnv>(async (c, next) => {
    await next();
    c.header("content-security-policy", csp);
    c.header("strict-transport-security", "max-age=63072000");
    c.header("x-content-type-options", "nosniff");
    c.header("referrer-policy", "strict-origin-when-cross-origin");
    c.header("x-frame-options", "DENY");
  });
