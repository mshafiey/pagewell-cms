import { createHostResetLink, createSetupLink } from "@pagewell/core";
import { runJobs } from "@pagewell/server";
import { type Env, isSet } from "./env.js";
import { type OpenSite, type Out, openSite } from "./site.js";

async function withSite<T>(
  dir: string,
  env: Env,
  out: Out,
  task: (site: OpenSite) => Promise<T>,
): Promise<T> {
  const site = await openSite(dir, env, out);
  try {
    return await task(site);
  } finally {
    await site.close();
  }
}

/** `pagewell migrate`: applies pending core and plugin migrations. */
export function migrate(dir: string, env: Env, out: Out): Promise<number> {
  return withSite(dir, env, out, async (site) => {
    const count = Object.values(site.applied).reduce((sum, names) => sum + names.length, 0);
    out(`Database is up to date (${site.dataDir}). Plugin migrations applied: ${count}.`);
    return 0;
  });
}

/** `pagewell jobs run`: runs the background jobs once, for a host that schedules them itself. */
export function jobsRun(dir: string, env: Env, out: Out): Promise<number> {
  return withSite(dir, env, out, async (site) => {
    // The public address, for the links in webhook messages; unknown on a local run without it.
    const origin = isSet(env, "PUBLIC_URL") ? new URL(env.PUBLIC_URL as string).origin : null;
    const report = await runJobs(site.platform, site.plugins, origin);
    out(`Jobs ran: ${report.ran.join(", ") || "none"}.`);
    if (report.failed.length === 0) return 0;
    out(`Jobs failed: ${report.failed.join(", ")}. The log above says why.`);
    return 1;
  });
}

/** `pagewell setup-link`: a new one-time link to make the owner account, while there is none. */
export function setupLink(dir: string, env: Env, out: Out): Promise<number> {
  return withSite(dir, env, out, async (site) => {
    const link = await createSetupLink(site.deps);
    if (!link) {
      out("This site has an owner already. Lost the password? Run: npx pagewell reset-owner");
      return 1;
    }
    out("Open this link once to make the owner account (valid 30 minutes, any older link stops working):");
    out(`  ${link.url}`);
    return 0;
  });
}

/**
 * `pagewell reset-owner`: the hosting reset. Only someone with access to the host (its files and
 * secrets) can run it. The link works once for 15 minutes; using it sets a new password, ends every
 * session and removes the second factors. It is audited.
 */
export function resetOwner(dir: string, env: Env, out: Out, username?: string): Promise<number> {
  return withSite(dir, env, out, async (site) => {
    const link = await createHostResetLink(site.deps, username === undefined ? {} : { username });
    out("Open this link once to set a new owner password (valid 15 minutes). It signs out every session:");
    out(`  ${link.url}`);
    out("Do not share it: anyone with the link can take over the owner account until it is used.");
    return 0;
  });
}
