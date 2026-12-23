import { appendFileSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cloudflareApi } from "./cloudflare-api.js";
import { bucketOf, type Live, prepareParts } from "./cloudflare-parts.js";
import { CliError, loadProjectConfig } from "./config.js";
import type { Env } from "./env.js";
import type { Out } from "./site.js";
import { projectWrangler, type WranglerConfig } from "./wrangler.js";

const CONFIG = "wrangler.jsonc";

/** The site's name in the config. The bucket must follow it, or a renamed site would use the old one's photos. */
export function siteName({ name, r2_buckets }: WranglerConfig): string {
  if (!name || !/^[a-z0-9-]+$/.test(name))
    throw new CliError(1, `${CONFIG}: name must have only lowercase letters, digits and "-".`);
  const bucket = r2_buckets.find(({ binding }) => binding === "MEDIA")?.bucket_name;
  if (bucket !== bucketOf(name)) throw new CliError(1, `${CONFIG}: bucket_name must be ${bucketOf(name)}.`);
  return name;
}

/** A name for one of the sites of a repo: a part of its address, and short enough for every name made from it. */
const SITE_NAME = /^[a-z0-9]([a-z0-9-]{0,38}[a-z0-9])?$/;

export function checkSiteName(site: string) {
  if (!SITE_NAME.test(site))
    throw new CliError(2, 'A site name has 1 to 40 lowercase letters, digits and "-", not at its ends.');
}

/**
 * The config of the repo for one of its sites (ADR 0090): the Worker, the database and the bucket get the site's name.
 * They must have the repo's `base` name before, so a name chosen by hand is never replaced.
 */
export function configFor(text: string, base: string, site: string): string {
  checkSiteName(site);
  const names = (name: string) => [
    `"name": "${name}"`,
    `"database_name": "${name}"`,
    `"bucket_name": "${bucketOf(name)}"`,
  ];
  const wanted = names(site);
  return names(base).reduce((config, old, i) => {
    if (config.split(old).length !== 2) throw new CliError(1, `${CONFIG} must have this once: ${old}`);
    return config.replace(old, () => wanted[i] ?? old);
  }, text);
}

/** What the template's config has in place of the live values. */
const EMPTY = {
  database: '"database_id": "00000000-0000-0000-0000-000000000000"',
  kv: '"id": "00000000000000000000000000000000"',
  url: '"PUBLIC_URL": "https://example.com"',
  botCheck: '"TURNSTILE_SITE_KEY": ""',
};

/** The config of git. Stops when a live value is in it: the site has parts already, under ids chosen by hand. */
export function emptyConfig(text: string): string {
  for (const empty of Object.values(EMPTY))
    if (text.split(empty).length !== 2) throw new CliError(1, `${CONFIG} must have this once: ${empty}`);
  return text;
}

/** The same config with the values of the live site. */
export function liveConfig(text: string, live: Live, repo: string): string {
  const fill = (config: string, empty: string, values: Record<string, string>) =>
    config.replace(empty, () => JSON.stringify(values).slice(1, -1));
  const withDatabase = fill(emptyConfig(text), EMPTY.database, { database_id: live.databaseId });
  const withKv = fill(withDatabase, EMPTY.kv, { id: live.kvId });
  const withUrl = fill(withKv, EMPTY.url, { SITE_REPO: repo, PUBLIC_URL: live.publicUrl });
  return fill(withUrl, EMPTY.botCheck, { TURNSTILE_SITE_KEY: live.siteKey });
}

/**
 * `pagewell cloudflare-setup`: gets the owner's Cloudflare account ready for a deploy, in the GitHub workflow "go live"
 * (ADR 0084). It fills in `wrangler.jsonc`, so it runs only there, where the checkout is thrown away.
 */
export async function cloudflareSetup(
  dir: string,
  env: Env,
  out: Out,
  options: { secretsFile?: string; site?: string; fetcher?: typeof fetch } = {},
): Promise<number> {
  const { GITHUB_REPOSITORY: repo, GITHUB_ENV: githubEnv } = env;
  if (env.GITHUB_ACTIONS !== "true" || !repo || !githubEnv)
    throw new CliError(1, "cloudflare-setup runs only in the GitHub workflow go live. See README.md.");
  if (!options.secretsFile) throw new CliError(2, "Name the file for the secrets: --secrets-file <path>");
  const token = env.CLOUDFLARE_API_TOKEN?.trim();
  if (!token) throw new CliError(1, "The secret CLOUDFLARE_API_TOKEN is missing. See README.md.");
  const { platform } = (await loadProjectConfig(dir)).config;
  if (platform !== "cloudflare")
    throw new CliError(
      1,
      `cloudflare-setup is for platform "cloudflare"; this project runs on "${platform}".`,
    );

  const base = siteName(await projectWrangler(dir, "remote").config());
  const file = join(dir, CONFIG);
  const ofRepo = emptyConfig(readFileSync(file, "utf8"));
  const config = options.site ? configFor(ofRepo, base, options.site) : ofRepo;
  const site = { name: options.site || base, repo, wantedAccount: env.CLOUDFLARE_ACCOUNT_ID?.trim() };
  const live = await prepareParts(cloudflareApi(token, options.fetcher), site);
  writeFileSync(file, liveConfig(config, live, repo));
  writeFileSync(options.secretsFile, JSON.stringify(live.secrets), { mode: 0o600, flag: "wx" });
  // Wrangler asks which account to use when the token opens more than one.
  appendFileSync(githubEnv, `CLOUDFLARE_ACCOUNT_ID=${live.accountId}\nSITE_URL=${live.publicUrl}\n`);
  out(`Ready: ${live.publicUrl}`);
  return 0;
}
