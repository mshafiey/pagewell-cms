import { execFile } from "node:child_process";
import { CliError } from "./config.js";

/** Runs `gh`, the GitHub command, in the project. `input` goes to its stdin: a secret is never an argument. */
export type Gh = (args: readonly string[], input?: string) => Promise<string>;

export const projectGh =
  (dir: string): Gh =>
  (args, input) =>
    new Promise((done, fail) => {
      const options = { cwd: dir, maxBuffer: 32 * 1024 * 1024 };
      const child = execFile("gh", [...args], options, (error, stdout, stderr) => {
        if (!error) return done(stdout);
        if ((error as NodeJS.ErrnoException).code === "ENOENT")
          return fail(
            new CliError(1, "The GitHub command gh is missing. Install it: https://cli.github.com"),
          );
        const why = stderr.trim() || "it gave no reason";
        fail(new CliError(1, `gh ${args.slice(0, 2).join(" ")} failed: ${why.slice(0, 300)}`));
      });
      // gh may end before it reads its input; its exit says why.
      child.stdin?.on("error", () => {});
      child.stdin?.end(input ?? "");
    });

/** The variable that says an Environment is a site; "go live" checks it (ADR 0090). */
export const SITE_VARIABLE = "PAGEWELL_SITE";

/** The private repo of this project. "Go live" runs only for its owner, so the signed-in person must be that one. */
export async function ownRepo(gh: Gh): Promise<string> {
  const answer = await gh(["repo", "view", "--json", "nameWithOwner,isPrivate"]);
  const { nameWithOwner: repo, isPrivate } = JSON.parse(answer) as {
    nameWithOwner: string;
    isPrivate: boolean;
  };
  if (!isPrivate) throw new CliError(1, `${repo} is public. Go live works only in a private repo.`);
  const login = (await gh(["api", "user", "--jq", ".login"])).trim();
  if (login.toLowerCase() !== repo.split("/")[0]?.toLowerCase())
    throw new CliError(1, `gh is signed in as ${login}, not as the owner of ${repo}. Run: gh auth switch`);
  return repo;
}

type Variables = { variables: { name: string; value: string }[] };
const environments = (repo: string) => `repos/${repo}/environments`;

/** The names of the repo's sites: the Environments that `site add` finished. */
export async function siteNames(gh: Gh, repo: string): Promise<string[]> {
  const page = JSON.parse(await gh(["api", `${environments(repo)}?per_page=100`])) as {
    total_count: number;
    environments: { name: string }[];
  };
  if (page.total_count > page.environments.length)
    throw new CliError(1, `${repo} has more Environments than this command can read.`);
  const sites: string[] = [];
  for (const { name } of page.environments) {
    const path = `${environments(repo)}/${encodeURIComponent(name)}/variables?per_page=30`;
    const { variables } = JSON.parse(await gh(["api", path])) as Variables;
    if (variables.some((v) => v.name === SITE_VARIABLE && v.value === name)) sites.push(name);
  }
  return sites.sort();
}

type Rules = { branch_policies: { name: string }[] };

/**
 * Makes the Environment of a site, which only `main` may use, and saves the token in it. The variable comes last: until
 * then "go live" refuses the site, and `site add` can run again.
 */
export async function saveSite(gh: Gh, repo: string, name: string, token: string): Promise<void> {
  const path = `${environments(repo)}/${name}`;
  const rulesPath = `${path}/deployment-branch-policies`;
  const policy = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  await gh(["api", "--method", "PUT", path, "--input", "-"], JSON.stringify(policy));
  const rules = async () => (JSON.parse(await gh(["api", rulesPath])) as Rules).branch_policies;
  if ((await rules()).length === 0)
    await gh(
      ["api", "--method", "POST", rulesPath, "--input", "-"],
      JSON.stringify({ name: "main", type: "branch" }),
    );
  if ((await rules()).some((rule) => rule.name !== "main"))
    throw new CliError(1, `The Environment ${name} of ${repo} allows other branches than main. Remove them.`);
  const scope = ["--env", name, "--repo", repo];
  await gh(["secret", "set", "CLOUDFLARE_API_TOKEN", ...scope], token);
  await gh(["variable", "set", SITE_VARIABLE, ...scope, "--body", name]);
}
