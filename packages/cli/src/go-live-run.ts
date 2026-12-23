import { CliError } from "./config.js";
import type { Gh } from "./github.js";

const WORKFLOW = "go-live.yml";
const POLL_MS = 5_000;
/** The job may take 15 minutes, and it can wait for another run. */
const MAX_POLLS = 360;

export type GoLive = { gh: Gh; repo: string; wait?: (ms: number) => Promise<void> };
export type GoLiveAction = "deploy" | "first login";

const sleep = (ms: number) => new Promise<void>((done) => setTimeout(done, ms));

type Run = { id: number; url: string };

/** Starts the workflow. GitHub answers which run it is: another one may start at the same moment. */
async function start({ gh, repo }: GoLive, action: GoLiveAction, site: string): Promise<Run> {
  const path = `repos/${repo}/actions/workflows/${WORKFLOW}/dispatches`;
  const body = { ref: "main", inputs: { action, site }, return_run_details: true };
  const answer = await gh(["api", "--method", "POST", path, "--input", "-"], JSON.stringify(body));
  const { workflow_run_id: id, html_url: url } = JSON.parse(answer || "{}") as {
    workflow_run_id?: number;
    html_url?: string;
  };
  if (!id || !url) throw new CliError(1, "GitHub did not say which run it started. Look in GitHub Actions.");
  return { id, url };
}

/** Runs "go live" for one site and waits for its end. Fails unless it went well. */
export async function goLive(on: GoLive, action: GoLiveAction, site: string): Promise<Run> {
  const run = await start(on, action, site);
  const view = ["run", "view", String(run.id), "--repo", on.repo, "--json", "status,conclusion"];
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
  const log = await gh(["run", "view", String(run.id), "--repo", repo, "--log"]);
  const link = /Open this link once to make the owner account[^\n]*\n[^\n]*?(https:\/\/\S+)/.exec(log)?.[1];
  if (!link) throw new CliError(1, `The link is in the log of this run: ${run.url}`);
  return link;
}
