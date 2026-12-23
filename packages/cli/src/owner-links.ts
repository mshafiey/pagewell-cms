import { createHostResetLink, createSetupLink, type Deps, type IssuedLink } from "@pagewell/core";
import { cloudflareLink } from "./cloudflare-link.js";
import { CliError, loadProjectConfig } from "./config.js";
import type { Env } from "./env.js";
import type { Out } from "./site.js";
import { withSite } from "./tasks.js";
import type { Target } from "./wrangler.js";

/** Makes a link with `make`, one of core's functions, on the site of this project. */
async function linkOf<T extends IssuedLink | null>(
  { dir, env, out, target }: { dir: string; env: Env; out: Out; target: Target | undefined },
  make: (deps: Deps) => Promise<T>,
): Promise<T> {
  const { config } = await loadProjectConfig(dir);
  if (config.platform === "node") {
    if (target)
      throw new CliError(2, `--${target} is for a site on Cloudflare; this project runs on "node".`);
    return withSite(dir, env, out, (site) => make(site.deps));
  }
  if (!target) throw new CliError(2, "Add --remote (your live site) or --local (the copy on this computer).");
  return cloudflareLink(dir, out, target, make);
}

/** `pagewell setup-link`: a new one-time link to make the owner account, while there is none. */
export async function setupLink(dir: string, env: Env, out: Out, target?: Target): Promise<number> {
  const link = await linkOf({ dir, env, out, target }, createSetupLink);
  if (!link) {
    const flag = target ? ` --${target}` : "";
    out(`This site has an owner already. Lost the password? Run: npx pagewell reset-owner${flag}`);
    return 1;
  }
  out("Open this link once to make the owner account (valid 30 minutes, any older link stops working):");
  out(`  ${link.url}`);
  return 0;
}

/**
 * `pagewell reset-owner`: the hosting reset. Only someone with access to the host (its files and
 * secrets, or the Cloudflare account) can run it. The link works once for 15 minutes; using it sets a new
 * password, ends every session and removes the second factors. It is audited.
 */
export async function resetOwner(
  dir: string,
  env: Env,
  out: Out,
  { username, target }: { username?: string; target?: Target } = {},
): Promise<number> {
  const link = await linkOf({ dir, env, out, target }, (deps) =>
    createHostResetLink(deps, username === undefined ? {} : { username }),
  );
  out("Open this link once to set a new owner password (valid 15 minutes). It signs out every session:");
  out(`  ${link.url}`);
  out("Do not share it: anyone with the link can take over the owner account until it is used.");
  return 0;
}
