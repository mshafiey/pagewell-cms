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
import type { Platform } from "@pagewell/core/ports";

/** How often the adapter should call `runJobs`: scheduled posts go live at most this late. */
export const JOBS_EVERY_MINUTES = 5;
/** Set after the weekly jobs ran; while it is there, they wait. */
export const WEEKLY_KEY = "jobs:weekly";
const WEEK_SECONDS = 7 * 24 * 3600;
/** After a failed weekly job, the whole weekly batch is tried again this much later (not on every call). */
const RETRY_SECONDS = 3600;

type Job = [name: string, run: (deps: Deps) => Promise<unknown>];

/** The plugins' jobs of one tier, after core's (ADR 0033). */
const ofPlugins = (plugins: PluginRegistry, every: "run" | "week"): Job[] =>
  pluginJobs(plugins, every).map((job): Job => [job.name, (deps) => job.run(deps)]);

/**
 * Every run: due posts and pages go live (one query when none is due), then the search index catches
 * up, plugin items included (every registered content type, so a plugin turned on again is ready),
 * then the webhook's waiting changes are sent (ADR 0063).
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

/** Once a week: the backup first, then the clean-ups, each on its own (one failing leaves the others). */
const WEEKLY: readonly Job[] = [
  ["weekly backup", runWeeklyBackup],
  ["purge old trash", purgeOldTrash],
  ["purge old audit", purgeOldAudit],
  ["purge deleted media", purgeDeletedMedia],
];

export type JobsReport = { ran: string[]; failed: string[] };

async function runAll(deps: Deps, jobs: readonly Job[], report: JobsReport) {
  for (const [name, run] of jobs) {
    try {
      const result = await run(deps);
      deps.log.info("job done", { job: name, result });
      report.ran.push(name);
    } catch (error) {
      deps.log.error("job failed", { job: name, error });
      report.failed.push(name);
    }
  }
}

/**
 * The site's background work, called by the adapter's timer every few minutes. One entry point for
 * every platform: the weekly jobs run on the first call after a week (a key in `Kv` remembers the
 * last run), so an adapter needs one timer only. When a core weekly job fails, the batch runs again an hour
 * later. Plugin jobs run after core's in each tier, only while their plugin is on. `siteOrigin` is the
 * public site's, for the addresses in webhook messages; null when it is not known (they carry none).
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
  await runAll(deps, [...frequent(plugins, siteOrigin), ...ofPlugins(plugins, "run")], report);
  if ((await platform.kv.get(WEEKLY_KEY)) !== null) return report;
  const before = report.failed.length;
  await runAll(deps, WEEKLY, report);
  const ttl = report.failed.length === before ? WEEK_SECONDS : RETRY_SECONDS;
  // A failing plugin job is logged but never runs the backup again an hour later.
  await runAll(deps, ofPlugins(plugins, "week"), report);
  await platform.kv.put(WEEKLY_KEY, deps.clock.now(), { expirationTtl: ttl });
  return report;
}
