import {
  createDeps,
  type Deps,
  deliverWebhooks,
  publishDueContent,
  purgeDeletedMedia,
  purgeOldAudit,
  purgeOldTrash,
  rebuildSearchIndex,
  registerSearchIndex,
  registerSiteVersion,
  registerWebhookOutbox,
  runWeeklyBackup,
} from "@pagewell/core";
import { attachPluginHooks, itemPages, type PluginRegistry, pluginJobs } from "@pagewell/core/plugins";
import type { Kv, Platform } from "@pagewell/core/ports";

/** How often the adapter should call `runJobs`: scheduled posts go live at most this late. */
export const JOBS_EVERY_MINUTES = 5;
/** Set after the weekly jobs ran; while it is there, they wait. */
export const WEEKLY_KEY = "jobs:weekly";
/** The index of the next weekly job while a weekly round is under way. */
const WEEKLY_STEP_KEY = "jobs:weekly:step";
const WEEK_SECONDS = 7 * 24 * 3600;
/** After a failed core weekly job, the whole weekly round starts again this much later (not on every call). */
const RETRY_SECONDS = 3600;

type Job = [name: string, run: (deps: Deps) => Promise<unknown>];

/** The plugins' jobs of one tier, after core's (ADR 0033). */
const ofPlugins = (plugins: PluginRegistry, every: "run" | "week"): Job[] =>
  pluginJobs(plugins, every).map((job): Job => [job.name, (deps) => job.run(deps)]);

/**
 * Every run: due posts and pages go live (one query when none is due), then the search index catches
 * up, plugin items included (every registered content type, so a plugin turned on again is ready),
 * then the webhook's waiting changes are sent (ADR 0063). Each answers how much it did: 0 is idle.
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
];

/** Once a week, one job per quiet run: the backup first, then the clean-ups. */
const WEEKLY: readonly Job[] = [
  ["weekly backup", runWeeklyBackup],
  ["purge old trash", purgeOldTrash],
  ["purge old audit", purgeOldAudit],
  ["purge deleted media", purgeDeletedMedia],
];

export type JobsReport = { ran: string[]; failed: string[] };

/** Runs the jobs in order; answers true when every one ran and did nothing (each returned 0). */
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

/**
 * The next job of the weekly round (core's, then the plugins'), and the round's state in `Kv`.
 * A failing core job starts the whole round again an hour later; a failing plugin job does not
 * (ADR 0033), so a broken plugin cannot make the backup run every hour.
 */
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
 * The site's background work, called by the adapter's timer every few minutes. One entry point for
 * every platform, and every call stays under the 50 database queries a Cloudflare Worker may make on
 * the free plan (ADR 0085): the frequent jobs run on every call, each with a bounded batch; the
 * weekly round runs one job per call, and only on a call whose core frequent jobs had nothing to
 * do, so a busy call never carries a weekly job too. `Kv` remembers the round's place and its last
 * end, so an adapter needs one timer only. Plugin jobs run after core's in each tier, only while
 * their plugin is on. `siteOrigin` is the public site's, for the addresses in webhook messages; null
 * when it is not known (they carry none).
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
  await runAll(deps, ofPlugins(plugins, "run"), report);
  if (!idle || (await platform.kv.get(WEEKLY_KEY)) !== null) return report;
  await runWeeklyStep(deps, platform.kv, plugins, report);
  return report;
}
