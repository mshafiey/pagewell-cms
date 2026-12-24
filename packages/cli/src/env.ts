import { randomBytes } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseEnv } from "node:util";
import type { CoreConfig } from "@pagewell/core/ports";
import { CliError } from "./config.js";

export type Env = Readonly<Record<string, string | undefined>>;

type Setting = { name: string; required: boolean; startOnly?: true; about: string };

/**
 * The settings the site reads from the environment. Names only here; values never leave `Env`.
 * `startOnly`: needed to serve visitors, not by a command that only opens the database.
 */
export const ENV_VARS: readonly Setting[] = [
  { name: "PAGEWELL_SECRET", required: true, about: "signs sign-ins; 32+ random bytes" },
  { name: "PUBLIC_URL", required: true, about: "the site's https address" },
  { name: "ADMIN_URL", required: false, about: "the admin's own https address; default PUBLIC_URL/admin" },
  {
    name: "TURNSTILE_SITE_KEY",
    required: true,
    startOnly: true,
    about: "Cloudflare Turnstile, the bot check",
  },
  { name: "TURNSTILE_SECRET_KEY", required: true, startOnly: true, about: "Turnstile's secret key" },
  {
    name: "PAGEWELL_PROXY_HEADER",
    required: true,
    startOnly: true,
    about: "header your reverse proxy sets to the visitor's address, or none without a proxy",
  },
  { name: "PORT", required: false, about: "default 3000" },
  { name: "HOST", required: false, about: "address start listens on; default 127.0.0.1" },
  { name: "PAGEWELL_DATA_DIR", required: false, about: "database and media; default ./data" },
  {
    name: "EMAIL_FROM",
    required: false,
    about: "sender of sign-in emails, like Site <no-reply@example.com>",
  },
  { name: "BREVO_API_KEY", required: false, about: "sends those emails with Brevo" },
  { name: "RESEND_API_KEY", required: false, about: "sends them with Resend instead" },
  { name: "EMAIL_PROVIDER", required: false, about: "resend: use Resend although a Brevo key is there" },
  { name: "SHARED_EMAIL", required: false, about: "1: the sender is shared between sites, remind the owner" },
  { name: "OWNER_EMAIL", required: false, about: "the first owner's address, to email the setup link" },
];

/**
 * The process environment over the project's `.env` file (the process wins). The file is read by
 * this program only; its values are never printed.
 */
export function readEnv(dir: string, processEnv: Env = process.env): Env {
  const file = join(dir, ".env");
  const fromFile = existsSync(file) ? parseEnv(readFileSync(file, "utf8")) : {};
  return { ...fromFile, ...processEnv };
}

export const isSet = (env: Env, name: string): boolean => (env[name] ?? "").trim() !== "";

/** The names of the required settings that are not set: all that `start` needs. */
export const missingSettings = (env: Env, settings = ENV_VARS): string[] =>
  settings.filter((v) => v.required && !isSet(env, v.name)).map((v) => v.name);

export type SiteSettings = {
  config: CoreConfig;
  dataDir: string;
  port: number;
  /** Lines to show the person, like where the secret of a local site is. */
  notes: string[];
};

/** A blank value (like `PORT=` in `.env.example`) means the default. */
function portOf(value: string | undefined): number {
  const port = value?.trim() ? Number(value) : 3000;
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new CliError(2, "The port must be a whole number from 1 to 65535.");
  }
  return port;
}

const LOCAL_SECRET = "local-secret.key";

/**
 * The secret of a local site that has none in its settings: made once and kept beside the database,
 * because the stored passwords only work with it. Only the person who runs the site can read the file.
 * Without `create` (every command but `dev`) nothing is written: it may be the shell of a real host.
 */
function localSecret(dataDir: string, create: boolean): string {
  const file = join(dataDir, LOCAL_SECRET);
  if (!existsSync(file)) {
    if (!create) {
      throw new CliError(
        1,
        "PAGEWELL_SECRET is not set. Set it, or run `pagewell dev` once to make a local one.",
      );
    }
    mkdirSync(dataDir, { recursive: true });
    writeFileSync(file, randomBytes(32).toString("base64url"), { mode: 0o600, flag: "wx" });
  }
  return readFileSync(file, "utf8").trim();
}

/**
 * The core settings for a command. Production (`mode`, else `NODE_ENV`) needs `PAGEWELL_SECRET` and
 * `PUBLIC_URL`; otherwise the site is local on `http://localhost:<port>` and may use `localSecret`.
 */
export function siteSettings(
  dir: string,
  env: Env,
  options: { port?: string; mode?: "local" | "production" } = {},
): SiteSettings {
  const production = (options.mode ?? env.NODE_ENV) === "production";
  const port = portOf(options.port ?? env.PORT);
  const dataDir = resolve(dir, env.PAGEWELL_DATA_DIR || "data");
  const missing = missingSettings(
    env,
    ENV_VARS.filter((v) => !v.startOnly),
  );
  if (production && missing.length > 0) {
    throw new CliError(1, `Missing ${missing.join(", ")}. Run: npx pagewell doctor`);
  }
  const notes: string[] = [];
  let authSecret = env.PAGEWELL_SECRET?.trim() ?? "";
  if (!authSecret) {
    authSecret = localSecret(dataDir, options.mode === "local");
    notes.push(
      `PAGEWELL_SECRET is not set: using ${join(dataDir, LOCAL_SECRET)}. Keep that file: passwords stop working without it.`,
    );
  }
  const address = (name: string) => (env[name] ?? "").trim().replace(/\/$/, "");
  const publicUrl = production ? address("PUBLIC_URL") : `http://localhost:${port}`;
  const adminUrl = production ? address("ADMIN_URL") : "";
  const ownerEmail = env.OWNER_EMAIL?.trim();
  const config: CoreConfig = {
    env: production ? "production" : "local",
    adminOrigin: adminUrl || publicUrl,
    ...(adminUrl && { siteOrigin: publicUrl }),
    authSecret,
    ...(ownerEmail && { ownerEmail }),
    ...(env.SHARED_EMAIL?.trim() === "1" && { sharedEmail: true }),
  };
  return { config, dataDir, port, notes };
}
