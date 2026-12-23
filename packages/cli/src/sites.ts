import { cloudflareApi } from "./cloudflare-api.js";
import { checkDomainName } from "./cloudflare-domain.js";
import { checkAccount } from "./cloudflare-parts.js";
import { checkSiteName } from "./cloudflare-setup.js";
import { CliError, loadProjectConfig } from "./config.js";
import {
  checkFree,
  type Gh,
  hasSharedToken,
  ownRepo,
  projectGh,
  saveDomain,
  saveSite,
  siteNames,
} from "./github.js";
import { firstLoginLink, type GoLive, goLive } from "./go-live-run.js";
import { type Ask, askInTerminal } from "./prompt.js";
import { checkRegion, regionHere } from "./region.js";
import type { Out } from "./site.js";

// `pagewell site …`: the sites of one repo, each a GitHub Environment (ADR 0091), alone in a Cloudflare
// account or next to others (ADR 0092).

export type SiteCommand = { action?: string; site?: string; domain?: string; region?: string; all?: boolean };
/** What reaches outside; tests pass their own. */
export type SiteTools = {
  gh?: Gh;
  ask?: Ask;
  fetcher?: typeof fetch;
  timeZone?: string;
  wait?: GoLive["wait"];
};

type Sites = { on: GoLive; names: string[]; out: Out };

function nameOf(site: string | undefined, action: string): string {
  if (!site) throw new CliError(2, `Name the site: pagewell site ${action} <name>`);
  checkSiteName(site);
  return site;
}

function known({ names, on }: Sites, site: string): string {
  if (names.includes(site)) return site;
  throw new CliError(1, `${on.repo} has no site "${site}". Its sites: ${names.join(", ") || "none"}.`);
}

async function login({ on, out }: Sites, site: string) {
  out(`${site}: making the first login link …`);
  const run = await goLive(on, "first login", site);
  out("Open this link once to make the owner account (valid 30 minutes):");
  out(`  ${await firstLoginLink(on, run)}`);
}

/** Asks for the token of the site's own account and looks there; the token never leaves this function but to be saved. */
async function askToken(name: string, repo: string, domain: string | undefined, out: Out, tools: SiteTools) {
  const { ask = askInTerminal, fetcher } = tools;
  const token = await ask("Cloudflare API token of this site's account (hidden): ", { hidden: true });
  if (!token) throw new CliError(1, "No token. Nothing was changed.");
  const { accountName, host } = await checkAccount(cloudflareApi(token, fetcher), { name, repo, domain });
  out(`Site:    https://${host}\nAccount: ${accountName}`);
  return token;
}

type Place = { domain?: string | undefined; region?: string | undefined };

async function add(sites: Sites, site: string, { domain, region }: Place, tools: SiteTools) {
  const { ask = askInTerminal } = tools;
  const { on, out } = sites;
  await checkFree(on.gh, on.repo, site);
  const shared = await hasSharedToken(on.gh, on.repo);
  const token = shared ? undefined : await askToken(site, on.repo, domain, out, tools);
  // GitHub shows no secret, so the account of a shared token is checked in "go live", before anything is made.
  if (shared)
    out(`Site:    ${domain ? `https://${domain}` : `${site} on workers.dev`}\nAccount: of the repo's token`);
  out(`Region:  ${region ?? "chosen by Cloudflare"} (it cannot be changed later; other one: --region)`);
  out(`Repo:    ${on.repo}`);
  const answer = await ask("Save this site on GitHub and put it online now? (y/N) ");
  if (!/^y(es)?$/i.test(answer)) throw new CliError(1, "Stopped. Nothing was changed.");

  await saveSite(on.gh, on.repo, site, { token, domain, region });
  out(`${site}: saved. Next time: pagewell site deploy ${site}`);
  await deploy(sites, [site]);
  await login(sites, site);
}

/** One by one: the first error stops the rest, so a bad version does not reach every site. */
async function deploy({ on, out }: Sites, names: readonly string[]) {
  for (const [i, site] of names.entries()) {
    out(`${site}: deploying (${i + 1} of ${names.length}) …`);
    await goLive(on, "deploy", site);
    out(`${site}: online`);
  }
}

async function changeDomain(sites: Sites, site: string, domain: string) {
  await saveDomain(sites.on.gh, sites.on.repo, site, domain);
  await deploy(sites, [site]);
}

/** The site the command is for, "" for `list` and `--all`; wrong use stops here. */
function checkedName({ action = "", site, domain, region, all }: SiteCommand): string {
  if (!["add", "domain", "list", "deploy", "login"].includes(action))
    throw new CliError(
      2,
      "Use: pagewell site add <name>, domain <name> <domain>, list, deploy <name> (or --all), login <name>",
    );
  if (action === "domain" && !domain) throw new CliError(2, "Use: pagewell site domain <name> <domain>");
  if (domain && action !== "add" && action !== "domain")
    throw new CliError(2, "--domain is for: pagewell site add <name>");
  if (region && action !== "add") throw new CliError(2, "--region is for: pagewell site add <name>");
  if (domain) checkDomainName(domain);
  if (region) checkRegion(region);
  if (all && (action !== "deploy" || site)) throw new CliError(2, "--all is for: pagewell site deploy --all");
  return action === "list" || all ? "" : nameOf(site, action);
}

/** `pagewell site add|domain|list|deploy|login`. */
export async function siteCommand(
  dir: string,
  out: Out,
  { action = "", site, domain, region, all = false }: SiteCommand,
  tools: SiteTools = {},
): Promise<number> {
  const name = checkedName({
    action,
    all,
    ...(site && { site }),
    ...(domain && { domain }),
    ...(region && { region }),
  });
  const { platform } = (await loadProjectConfig(dir)).config;
  if (platform !== "cloudflare")
    throw new CliError(1, `pagewell site is for platform "cloudflare"; this project runs on "${platform}".`);

  const gh = tools.gh ?? projectGh(dir);
  const repo = await ownRepo(gh);
  const on = { gh, repo, ...(tools.wait && { wait: tools.wait }) };
  const sites: Sites = { on, names: await siteNames(gh, repo), out };
  if (action === "add")
    await add(sites, name, { domain, region: region ?? regionHere(tools.timeZone) }, tools);
  else if (action === "domain") await changeDomain(sites, known(sites, name), domain ?? "");
  else if (action === "login") await login(sites, known(sites, name));
  else if (action === "deploy") await deploy(sites, all ? sites.names : [known(sites, name)]);
  if ((action === "list" || all) && sites.names.length === 0)
    out("No sites yet. Add one: pagewell site add <name>");
  else if (action === "list") for (const each of sites.names) out(each);
  return 0;
}
