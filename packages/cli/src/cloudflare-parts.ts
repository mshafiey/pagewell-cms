import { randomBytes } from "node:crypto";
import { type Cloudflare, getOrNull } from "./cloudflare-api.js";
import { adminHostOf, checkDomain } from "./cloudflare-domain.js";
import { CliError } from "./config.js";

/** What a deploy needs and git does not have. */
export type Live = {
  accountId: string;
  databaseId: string;
  kvId: string;
  publicUrl: string;
  /** The admin's own address, on a site with a domain. */
  adminUrl?: string;
  siteKey: string;
  /** For the Worker. `PAGEWELL_SECRET` only the first time: Cloudflare keeps it and nobody can read it. */
  secrets: Record<string, string>;
};

/** `repo`: the GitHub repository. The Worker keeps it as `SITE_REPO`, which says whose site it is. */
export type Site = {
  name: string;
  repo: string;
  /** The site's own domain in the same account; without it the free `workers.dev` address. */
  domain?: string | undefined;
  /** Where new parts are kept (`region.ts`). A part that is there never moves. */
  region?: string | undefined;
  wantedAccount?: string | undefined;
};

export const bucketOf = (name: string) => `${name}-media`;

type Account = { id: string; name?: string };

async function accountOf(cf: Cloudflare, wanted: string | undefined): Promise<Account> {
  const accounts = await cf<Account[]>("/accounts");
  if (wanted) {
    const found = accounts.find((account) => account.id === wanted);
    if (found) return found;
    throw new CliError(1, "The token cannot open the account in CLOUDFLARE_ACCOUNT_ID.");
  }
  const [only, ...others] = accounts;
  if (only && others.length === 0) return only;
  throw new CliError(
    1,
    only
      ? "The token opens more than one account. Make one for a single account, or set the variable CLOUDFLARE_ACCOUNT_ID."
      : "The token opens no account. It needs the right Account Settings: Read.",
  );
}

const PAGE = 100;

/** The part with this name in a list of Cloudflare. A full page can hide it, and a second one would be made. */
async function findIn<T>(cf: Cloudflare, path: string, isIt: (part: T) => boolean): Promise<T | undefined> {
  const parts = await cf<T[]>(`${path}?per_page=${PAGE}`);
  const found = parts.find(isIt);
  if (!found && parts.length >= PAGE)
    throw new CliError(
      1,
      `The account has ${PAGE} or more of ${path}: this site's part may be further down.`,
    );
  return found;
}

type Widget = { sitekey: string; name: string; secret?: string; domains?: string[]; mode?: string };

/** The bot check of sign-in and forms, only for these addresses. One that is there gets a new address added. */
async function botCheckOf(cf: Cloudflare, account: string, name: string, hosts: string[]) {
  const widgets = `${account}/challenges/widgets`;
  const found = await findIn<Widget>(cf, widgets, (widget) => widget.name === name);
  const widget = found
    ? await cf<Widget>(`${widgets}/${found.sitekey}`)
    : await cf<Widget>(widgets, { name, domains: hosts, mode: "managed" });
  const { sitekey, secret, domains = hosts, mode = "managed" } = widget;
  const missing = hosts.filter((host) => !domains.includes(host));
  if (missing.length > 0)
    await cf(`${widgets}/${sitekey}`, { name, mode, domains: [...domains, ...missing] }, "PUT");
  if (!secret) throw new CliError(1, "Cloudflare gave no secret for the Turnstile widget.");
  return { siteKey: sitekey, secret };
}

type Binding = { name: string; text?: string };

/**
 * Whether the site's Worker has its sign-in secret: a new one would make every password useless. Stops when the Worker
 * is not of this repo: a deploy would replace that site and use its database.
 */
async function hasSignInSecret(cf: Cloudflare, account: string, { name, repo }: Site): Promise<boolean> {
  const worker = `${account}/workers/scripts/${name}`;
  const settings = await getOrNull<{ bindings: Binding[] }>(cf, `${worker}/settings`);
  if (!settings) return false;
  if (settings.bindings.find((binding) => binding.name === "SITE_REPO")?.text !== repo)
    throw new CliError(
      1,
      `This account has a Worker "${name}" that was not made by ${repo}. Change the names in wrangler.jsonc.`,
    );
  const secrets = await cf<{ name: string }[]>(`${worker}/secrets`);
  return secrets.some((secret) => secret.name === "PAGEWELL_SECRET");
}

/** The account of the token and the site's address in it: its own domain, when that is free, or `workers.dev`. */
async function placeOf(cf: Cloudflare, { name, domain, wantedAccount }: Site) {
  const { id, name: accountName = id } = await accountOf(cf, wantedAccount);
  const account = `/accounts/${id}`;
  const free = await getOrNull<{ subdomain: string }>(cf, `${account}/workers/subdomain`);
  if (!free?.subdomain)
    throw new CliError(1, "Open Workers & Pages once in the Cloudflare dashboard, then run this again.");
  for (const address of domain ? [domain, adminHostOf(domain)] : [])
    await checkDomain(cf, { accountId: id, worker: name, domain: address });
  const host = domain || `${name}.${free.subdomain}.workers.dev`;
  return { accountId: id, accountName, account, host, ...(domain && { adminHost: adminHostOf(domain) }) };
}

/**
 * Looks whether a site can go in the account of this token, and makes nothing: a right that is missing, R2 that is off
 * or a Worker of another repo stops here. It cannot see whether the token may also write.
 */
export async function checkAccount(cf: Cloudflare, site: Site) {
  const { account, accountName, host } = await placeOf(cf, site);
  await hasSignInSecret(cf, account, site);
  for (const part of ["d1/database", "r2/buckets", "storage/kv/namespaces", "challenges/widgets"])
    await cf(`${account}/${part}`);
  return { accountName, host };
}

/**
 * Finds the parts of the site in the owner's account by its name and makes the missing ones: the database, the bucket,
 * the key-value store and the bot check. Deletes nothing, and changes only the addresses of the bot check.
 */
export async function prepareParts(cf: Cloudflare, site: Site): Promise<Live> {
  const { name, region } = site;
  const { accountId, account, host, adminHost } = await placeOf(cf, site);

  // First, before anything is made.
  const hasSecret = await hasSignInSecret(cf, account, site);

  const databases = await cf<{ uuid: string; name: string }[]>(`${account}/d1/database?name=${name}`);
  const database =
    databases.find((d) => d.name === name) ??
    (await cf<{ uuid: string }>(`${account}/d1/database`, {
      name,
      ...(region && { primary_location_hint: region }),
    }));

  const bucket = bucketOf(name);
  const { buckets } = await cf<{ buckets: { name: string }[] }>(
    `${account}/r2/buckets?name_contains=${bucket}`,
  );
  if (!buckets.some((b) => b.name === bucket))
    await cf(`${account}/r2/buckets`, { name: bucket, ...(region && { locationHint: region }) });

  const stores = `${account}/storage/kv/namespaces`;
  const store =
    (await findIn<{ id: string; title: string }>(cf, stores, (s) => s.title === name)) ??
    (await cf<{ id: string }>(stores, { title: name }));

  const { siteKey, secret } = await botCheckOf(cf, account, name, adminHost ? [host, adminHost] : [host]);
  const secrets: Record<string, string> = { TURNSTILE_SECRET_KEY: secret };
  if (!hasSecret) secrets.PAGEWELL_SECRET = randomBytes(32).toString("base64url");
  return {
    accountId,
    databaseId: database.uuid,
    kvId: store.id,
    publicUrl: `https://${host}`,
    ...(adminHost && { adminUrl: `https://${adminHost}` }),
    siteKey,
    secrets,
  };
}
