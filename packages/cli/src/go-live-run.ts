import { CliError } from "./config.js";
import type { Gh } from "./github.js";

const WORKFLOW = "go-live.yml";
const POLL_MS = 5_000;
/** The job may take 15 minutes, and it can wait for another run. */
const MAX_POLLS = 360;
/** GitHub needs a moment before a started run is in the list. */
const MAX_START_POLLS = 12;

export type GoLive = { gh: Gh; repo: string; wait?: (ms: number) => Promise<void> };
export type GoLiveAction = "deploy" | "first login";

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

type Run = { databaseId: number; url: string };

async function runs({ gh, repo }: GoLive): Promise<Run[]> {
  const list = ["run", "list", "--workflow", WORKFLOW, "--event", "workflow_dispatch", "--limit", "20"];
  return JSON.parse(await gh([...list, "--repo", repo, "--json", "databaseId,url"])) as Run[];
}

/** Starts the workflow and finds its run: GitHub does not say which one it started. */
async function start(on: GoLive, action: GoLiveAction, site: string): Promise<Run> {
  const before = new Set((await runs(on)).map((run) => run.databaseId));
  const inputs = ["-f", `action=${action}`, "-f", `site=${site}`];
  await on.gh(["workflow", "run", WORKFLOW, "--repo", on.repo, "--ref", "main", ...inputs]);
  for (let i = 0; i < MAX_START_POLLS; i++) {
    await (on.wait ?? sleep)(POLL_MS);
    const [run, ...others] = (await runs(on)).filter(({ databaseId }) => !before.has(databaseId));
    if (others.length > 0)
      throw new CliError(1, "Two runs of go live started at once. Look in GitHub Actions.");
    if (run) return run;
  }
  throw new CliError(1, "GitHub did not show the run of go live. Look in GitHub Actions.");
}

/** Runs "go live" for one site and waits for its end. Fails unless it went well. */
export async function goLive(on: GoLive, action: GoLiveAction, site: string): Promise<Run> {
  const run = await start(on, action, site);
  const view = ["run", "view", String(run.databaseId), "--repo", on.repo, "--json", "status,conclusion"];
  for (let i = 0; i < MAX_POLLS; i++) {
    const { status, conclusion } = JSON.parse(await on.gh(view)) as { status: string; conclusion: string };
    if (status === "completed") {
      if (conclusion === "success") return run;
      throw new CliError(1, `Go live (${action}) for ${site} ended with "${conclusion}": ${run.url}`);
    }
    await (on.wait ?? sleep)(POLL_MS);
  }
  throw new CliError(1, `Go live (${action}) for ${site} takes too long: ${run.url}`);
}

/** The one-time link that `setup-link` printed in the log of a "first login" run. */
export async function firstLoginLink({ gh, repo }: GoLive, run: Run): Promise<string> {
  const log = await gh(["run", "view", String(run.databaseId), "--repo", repo, "--log"]);
  const link = /Open this link once to make the owner account[^\n]*\n[^\n]*?(https:\/\/\S+)/.exec(log)?.[1];
  if (!link) throw new CliError(1, `The link is in the log of this run: ${run.url}`);
  return link;
}
