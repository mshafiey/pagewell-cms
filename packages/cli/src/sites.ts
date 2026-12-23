import { cloudflareApi } from "./cloudflare-api.js";
import { checkAccount } from "./cloudflare-parts.js";
import { checkSiteName } from "./cloudflare-setup.js";
import { CliError, loadProjectConfig } from "./config.js";
import { type Gh, ownRepo, projectGh, saveSite, siteNames } from "./github.js";
import { firstLoginLink, type GoLive, goLive } from "./go-live-run.js";
import { type Ask, askInTerminal } from "./prompt.js";
import type { Out } from "./site.js";

// `pagewell site …`: the sites of one repo, each a GitHub Environment with its own Cloudflare account (ADR 0091).

export type SiteCommand = { action?: string; site?: string; all?: boolean };
/** What reaches outside; tests pass their own. */
export type SiteTools = { gh?: Gh; ask?: Ask; fetcher?: typeof fetch; wait?: GoLive["wait"] };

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

async function add(sites: Sites, site: string, { ask = askInTerminal, fetcher }: SiteTools) {
  const { on, names, out } = sites;
  if (names.includes(site))
    throw new CliError(1, `The site "${site}" is there already. Update it: pagewell site deploy ${site}`);
  const token = await ask("Cloudflare API token of this site's account (hidden): ", { hidden: true });
  if (!token) throw new CliError(1, "No token. Nothing was changed.");
  const { accountName, host } = await checkAccount(cloudflareApi(token, fetcher), {
    name: site,
    repo: on.repo,
  });
  out(`Site:    https://${host}\nAccount: ${accountName}\nRepo:    ${on.repo}`);
  const answer = await ask("Save the token on GitHub and put this site online now? (y/N) ");
  if (!/^y(es)?$/i.test(answer)) throw new CliError(1, "Stopped. Nothing was changed.");

  await saveSite(on.gh, on.repo, site, token);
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

/** The site the command is for, "" for `list` and `--all`; wrong use stops here. */
function checkedName({ action = "", site, all }: SiteCommand): string {
  if (!["add", "list", "deploy", "login"].includes(action))
    throw new CliError(2, "Use: pagewell site add <name>, list, deploy <name> (or --all), login <name>");
  if (all && (action !== "deploy" || site)) throw new CliError(2, "--all is for: pagewell site deploy --all");
  return action === "list" || all ? "" : nameOf(site, action);
}

/** `pagewell site add|list|deploy|login`. */
export async function siteCommand(
  dir: string,
  out: Out,
  { action = "", site, all = false }: SiteCommand,
  tools: SiteTools = {},
): Promise<number> {
  const name = checkedName({ action, all, ...(site && { site }) });
  const { platform } = (await loadProjectConfig(dir)).config;
  if (platform !== "cloudflare")
    throw new CliError(1, `pagewell site is for platform "cloudflare"; this project runs on "${platform}".`);

  const gh = tools.gh ?? projectGh(dir);
  const repo = await ownRepo(gh);
  const on = { gh, repo, ...(tools.wait && { wait: tools.wait }) };
  const sites: Sites = { on, names: await siteNames(gh, repo), out };
  if (action === "add") await add(sites, name, tools);
  else if (action === "login") await login(sites, known(sites, name));
  else if (action === "deploy") await deploy(sites, all ? sites.names : [known(sites, name)]);
  if ((action === "list" || all) && sites.names.length === 0)
    out("No sites yet. Add one: pagewell site add <name>");
  else if (action === "list") for (const each of sites.names) out(each);
  return 0;
}
