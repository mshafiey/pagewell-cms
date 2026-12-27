import {
  createDeps,
  type Deps,
  deliverWebhooks,
  makeMissingCopies,
  publishDueContent,
  purgeDeletedMedia,
  purgeOldAudit,
  purgeOldTrash,
  rebuildSearchIndex,
  registerSearchIndex,
  registerSiteVersion,
  registerWebhookOutbox,
  runWeeklyBackup,
  tellSearchEngines,
} from "@pagewell/core";
import { attachPluginHooks, itemPages, type PluginRegistry, pluginJobs } from "@pagewell/core/plugins";
import type { Kv, Platform } from "@pagewell/core/ports";
import { createPublicDeps } from "@pagewell/core/public";
import { openPages } from "./public/open-pages.js";

/** How often the adapter should call `runJobs`: scheduled posts go live at most this late. */
export const JOBS_EVERY_MINUTES = 5;
/** Set after the weekly jobs ran; while it is there, they wait. */
export const WEEKLY_KEY = "jobs:weekly";
/** The next weekly job's index. */
const WEEKLY_STEP_KEY = "jobs:weekly:step";
const WEEK_SECONDS = 7 * 24 * 3600;
/** After a failed core weekly job, the round starts again this much later. */
const RETRY_SECONDS = 3600;

type Job = [name: string, run: (deps: Deps) => Promise<unknown>];

/** The plugins' jobs of one tier, after core's (ADR 0033). */
const ofPlugins = (plugins: PluginRegistry, every: "run" | "week"): Job[] =>
  pluginJobs(plugins, every).map((job): Job => [job.name, (deps) => job.run(deps)]);

/**
 * Every run: due posts and pages go live (one query when none is due), then the search index catches
 * up, plugin items included (every registered content type, so a plugin turned on again is ready),
 * then the webhook's waiting changes are sent (ADR 0063), then a few stored photos get the smaller
 * copies they lack (ADR 0107; one key read when the library is done).
 */
const frequent = (plugins: PluginRegistry, origin: string | null): Job[] => [
  ["publish due content", publishDueContent],
  [
    "rebuild search index",
    (deps) =>
      rebuildSearchIndex(
        deps,
        plugins.flatMap((p) => p.contentTypes),
      ),
  ],
  [
    "send webhooks",
    (deps) =>
      deliverWebhooks(deps, {
        origin,
        itemBase: (type) => itemPages(plugins).find((e) => e.type.id === type)?.page.base,
      }),
  ],
  ["make missing photo copies", makeMissingCopies],
];

/** Once a week, one job per quiet run: the backup first, then the clean-ups. */
const WEEKLY: readonly Job[] = [
  ["weekly backup", runWeeklyBackup],
  ["purge old trash", purgeOldTrash],
  ["purge old audit", purgeOldAudit],
  ["purge deleted media", purgeDeletedMedia],
];

/** Tells the search engines about changed pages, on a run where nothing else happened (ADR 0104). */
const tellSearch = (platform: Platform, plugins: PluginRegistry, origin: string): Job => [
  "tell the search engines",
  (deps) =>
    tellSearchEngines(deps, origin, async (settings) => {
      const site = { deps: createPublicDeps(platform, crypto.randomUUID()), origin, plugins, settings };
      const lists = await Promise.all(settings.locales.map((locale) => openPages(site, locale)));
      return Object.fromEntries(lists.flat().map(({ loc, lastmod = "" }) => [loc, lastmod]));
    }),
];

export type JobsReport = { ran: string[]; failed: string[] };

/** True when every job ran and returned 0. */
async function runAll(deps: Deps, jobs: readonly Job[], report: JobsReport): Promise<boolean> {
  let idle = true;
  for (const [name, run] of jobs) {
    try {
      const result = await run(deps);
      deps.log.info("job done", { job: name, result });
      report.ran.push(name);
      if (result !== 0) idle = false;
    } catch (error) {
      deps.log.error("job failed", { job: name, error });
      report.failed.push(name);
      idle = false;
    }
  }
  return idle;
}

/** The next job of the weekly round. A failing core job restarts the round an hour later (ADR 0033). */
async function runWeeklyStep(deps: Deps, kv: Kv, plugins: PluginRegistry, report: JobsReport) {
  const round = [...WEEKLY, ...ofPlugins(plugins, "week")];
  const index = Number(await kv.get(WEEKLY_STEP_KEY)) || 0;
  const job = round[index];
  const failedBefore = report.failed.length;
  if (job) await runAll(deps, [job], report);
  const coreFailed = index < WEEKLY.length && report.failed.length > failedBefore;
  if (job && !coreFailed && index + 1 < round.length) {
    await kv.put(WEEKLY_STEP_KEY, String(index + 1), { expirationTtl: WEEK_SECONDS });
    return;
  }
  await kv.delete(WEEKLY_STEP_KEY);
  await kv.put(WEEKLY_KEY, deps.clock.now(), { expirationTtl: coreFailed ? RETRY_SECONDS : WEEK_SECONDS });
}

/**
 * The site's background work, called by the adapter's timer every few minutes. Every call stays under
 * 50 database queries (ADR 0085): frequent jobs run on every call, weekly ones one per idle call.
 * A run that tells the search engines about changed pages does nothing after it.
 * Plugin jobs run after core's, only while their plugin is on. `siteOrigin`: for webhook links, or null.
 */
export async function runJobs(
  platform: Platform,
  plugins: PluginRegistry,
  siteOrigin: string | null,
): Promise<JobsReport> {
  const deps = createDeps(platform, crypto.randomUUID());
  // A scheduled post going live is a change plugin hooks listen to, like one made by a person.
  attachPluginHooks(plugins, deps);
  registerSearchIndex(deps);
  registerSiteVersion(deps);
  registerWebhookOutbox(deps);
  const report: JobsReport = { ran: [], failed: [] };
  const idle = await runAll(deps, frequent(plugins, siteOrigin), report);
  if (idle && siteOrigin !== null) {
    const failed = report.failed.length;
    const quiet = await runAll(deps, [tellSearch(platform, plugins, siteOrigin)], report);
    // It read every open page: the plugins' jobs and the weekly ones wait for the next run.
    if (!quiet && report.failed.length === failed) return report;
  }
  await runAll(deps, ofPlugins(plugins, "run"), report);
  if (!idle || (await platform.kv.get(WEEKLY_KEY)) !== null) return report;
  await runWeeklyStep(deps, platform.kv, plugins, report);
  return report;
}
