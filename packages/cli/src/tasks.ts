import { runJobs } from "@pagewell/server";
import { type Env, isSet } from "./env.js";
import { type OpenSite, type Out, openSite } from "./site.js";

/** Opens the site for one task and closes it, also after an error. */
export async function withSite<T>(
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

/** The public site origin from `PUBLIC_URL`, for the links in webhook messages; null unless a valid http(s) address. */
export function publicOrigin(env: Env): string | null {
  if (!isSet(env, "PUBLIC_URL")) return null;
  try {
    const url = new URL(env.PUBLIC_URL as string);
    return /^https?:$/.test(url.protocol) && url.origin !== "null" ? url.origin : null;
  } catch {
    return null;
  }
}

/** `pagewell jobs run`: runs the background jobs once, for a host that schedules them itself. */
export function jobsRun(dir: string, env: Env, out: Out): Promise<number> {
  return withSite(dir, env, out, async (site) => {
    const report = await runJobs(site.platform, site.plugins, publicOrigin(env));
    out(`Jobs ran: ${report.ran.join(", ") || "none"}.`);
    if (report.failed.length === 0) return 0;
    out(`Jobs failed: ${report.failed.join(", ")}. The log above says why.`);
    return 1;
  });
}
