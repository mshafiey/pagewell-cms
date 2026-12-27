import type { CoreConfig } from "@pagewell/core/ports";
import { EMAIL_SETTINGS } from "@pagewell/server";
import type { D1Database, Fetcher, ImagesBinding, KVNamespace, R2Bucket } from "./bindings.js";

/**
 * The Worker's environment: the bindings of the Wrangler config, its vars and its secrets. Rate-limit
 * bindings (`RL_*`) are looked up by name.
 */
export type CloudflareEnv = {
  DB: D1Database;
  MEDIA: R2Bucket;
  KV: KVNamespace;
  ASSETS: Fetcher;
  /** Optional: the Images binding. With it the site makes the smaller copies of every photo itself (ADR 0107). */
  IMAGES?: ImagesBinding;
  /** Secret: signs sign-ins; 32+ random bytes. */
  PAGEWELL_SECRET?: string;
  /** Var: the site's https address (`http://localhost:8787` in `wrangler dev`). */
  PUBLIC_URL?: string;
  /** Var, optional: the admin's own https address, like `https://admin.example.com`. */
  ADMIN_URL?: string;
  /** Var: Turnstile's public site key. */
  TURNSTILE_SITE_KEY?: string;
  /** Secret: Turnstile's secret key. */
  TURNSTILE_SECRET_KEY?: string;
  /** Secret or var, optional: the owner's address, for the setup link by email. */
  OWNER_EMAIL?: string;
  /** `1`: the sender of the emails is shared between sites, so the owner sees a reminder. */
  SHARED_EMAIL?: string;
  readonly [binding: string]: unknown;
};

/** The settings of a deploy, by kind. Names only: values are never printed. */
export const CLOUDFLARE_SETTINGS = {
  secrets: ["PAGEWELL_SECRET", "TURNSTILE_SECRET_KEY"],
  vars: ["PUBLIC_URL", "TURNSTILE_SITE_KEY"],
  /** `ADMIN_URL`: the admin at its own address. The others: sign-in and reset links by email. Each works as a secret or as a var. */
  optional: [...EMAIL_SETTINGS, "ADMIN_URL", "OWNER_EMAIL", "SHARED_EMAIL"],
} as const;

const LOCAL = /^http:\/\/(?:localhost|127\.0\.0\.1)(?::\d+)?$/;

const text = (env: CloudflareEnv, name: string): string => {
  const value = env[name];
  return typeof value === "string" ? value.trim() : "";
};

/** An address without the `/` that people often leave at its end. */
const addressOf = (env: CloudflareEnv, name: string) => text(env, name).replace(/\/$/, "");

/** Core's config from the Worker's environment. Throws naming the first missing setting, never a value. */
export function coreConfigOf(env: CloudflareEnv): CoreConfig {
  const publicUrl = addressOf(env, "PUBLIC_URL");
  const adminUrl = addressOf(env, "ADMIN_URL");
  const authSecret = text(env, "PAGEWELL_SECRET");
  if (!publicUrl) throw new Error("PUBLIC_URL is missing: set it in the vars of the Wrangler config");
  if (!authSecret) throw new Error("PAGEWELL_SECRET is missing: run `wrangler secret put PAGEWELL_SECRET`");
  const ownerEmail = text(env, "OWNER_EMAIL");
  return {
    env: LOCAL.test(publicUrl) ? "local" : "production",
    adminOrigin: adminUrl || publicUrl,
    ...(adminUrl && { siteOrigin: publicUrl }),
    authSecret,
    ...(ownerEmail && { ownerEmail }),
    ...(text(env, "SHARED_EMAIL") === "1" && { sharedEmail: true }),
  };
}

/** The Turnstile keys, or null when neither is set. Throws when only one of the two is set. */
export function turnstileKeysOf(env: CloudflareEnv): { siteKey: string; secretKey: string } | null {
  const siteKey = text(env, "TURNSTILE_SITE_KEY");
  const secretKey = text(env, "TURNSTILE_SECRET_KEY");
  if (!siteKey && !secretKey) return null;
  if (!siteKey || !secretKey)
    throw new Error("Set both TURNSTILE_SITE_KEY and TURNSTILE_SECRET_KEY, or neither");
  return { siteKey, secretKey };
}
