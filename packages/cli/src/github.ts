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

/** The variable with the site's own domain. Not `PAGEWELL_DOMAIN`: every Environment would inherit that of the repo. */
const DOMAIN_VARIABLE = "PAGEWELL_SITE_DOMAIN";
/** Where new parts of the site are kept. The repo can set it for all its sites. */
const REGION_VARIABLE = "PAGEWELL_REGION";
const TOKEN_SECRET = "CLOUDFLARE_API_TOKEN";

/** Whether the repo has a token for all its sites: they are then in one Cloudflare account. */
export async function hasSharedToken(gh: Gh, repo: string): Promise<boolean> {
  const secrets = JSON.parse(await gh(["secret", "list", "--repo", repo, "--json", "name"])) as {
    name: string;
  }[];
  return secrets.some(({ name }) => name === TOKEN_SECRET);
}

export async function saveDomain(gh: Gh, repo: string, site: string, domain: string): Promise<void> {
  await gh(["variable", "set", DOMAIN_VARIABLE, "--env", site, "--repo", repo, "--body", domain]);
}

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

const environments = (repo: string) => `repos/${repo}/environments`;
/** The mark while `site add` is not done. It is no site name, so "go live" refuses it. */
const UNFINISHED = "(unfinished)";

const linesOf = (text: string) => text.split("\n").filter(Boolean);

/** Every Environment of the repo with its `PAGEWELL_SITE`: a site's name, `UNFINISHED`, or "" when it is no site. */
async function marks(gh: Gh, repo: string): Promise<Map<string, string>> {
  const read = async (path: string, query: string) =>
    linesOf(await gh(["api", "--paginate", `${environments(repo)}${path}?per_page=30`, "--jq", query]));
  const found = new Map<string, string>();
  for (const name of await read("", ".environments[].name")) {
    const query = `.variables[] | select(.name == "${SITE_VARIABLE}") | .value`;
    const [mark = ""] = await read(`/${encodeURIComponent(name)}/variables`, query);
    found.set(name, mark);
  }
  return found;
}

/** The names of the repo's sites: the Environments that `site add` finished. */
export async function siteNames(gh: Gh, repo: string): Promise<string[]> {
  const all = [...(await marks(gh, repo))];
  return all.flatMap(([name, mark]) => (name === mark ? [name] : [])).sort();
}

/**
 * Stops when the name is taken: by a site, or by an Environment of something else, whose secrets must stay as they are.
 * One that `site add` began is free. GitHub does not see upper case in these names.
 */
export async function checkFree(gh: Gh, repo: string, site: string): Promise<void> {
  const taken = [...(await marks(gh, repo))].find(([name]) => name.toLowerCase() === site);
  if (!taken || taken[1] === UNFINISHED) return;
  const [name, mark] = taken;
  if (name === mark)
    throw new CliError(1, `The site "${site}" is there already. Update it: pagewell site deploy ${site}`);
  throw new CliError(1, `${repo} has an Environment "${name}" that is not a site. Choose another name.`);
}

type Rules = { branch_policies: { name: string; type?: string }[] };

/**
 * Makes the Environment of a site, which only the branch `main` may use, and saves its token in it, if it
 * has one of its own. Its mark is first
 * `UNFINISHED` and gets the name last: until then "go live" refuses the site, and `site add` can run again.
 */
export async function saveSite(
  gh: Gh,
  repo: string,
  name: string,
  {
    token,
    domain,
    region,
  }: { token?: string | undefined; domain?: string | undefined; region?: string | undefined },
): Promise<void> {
  const path = `${environments(repo)}/${name}`;
  const rulesPath = `${path}/deployment-branch-policies`;
  const policy = { deployment_branch_policy: { protected_branches: false, custom_branch_policies: true } };
  await gh(["api", "--method", "PUT", path, "--input", "-"], JSON.stringify(policy));
  const scope = ["--env", name, "--repo", repo];
  const mark = (value: string) => gh(["variable", "set", SITE_VARIABLE, ...scope, "--body", value]);
  await mark(UNFINISHED);
  const rules = async () => (JSON.parse(await gh(["api", rulesPath])) as Rules).branch_policies;
  if ((await rules()).length === 0)
    await gh(
      ["api", "--method", "POST", rulesPath, "--input", "-"],
      JSON.stringify({ name: "main", type: "branch" }),
    );
  const [only, ...others] = await rules();
  // A tag can be called main too. An older GitHub names no type: then it stops here as well.
  if (only?.name !== "main" || only.type !== "branch" || others.length > 0)
    throw new CliError(
      1,
      `The Environment ${name} of ${repo} must allow the branch main only. Correct it there.`,
    );
  if (token) await gh(["secret", "set", TOKEN_SECRET, ...scope], token);
  if (domain) await saveDomain(gh, repo, name, domain);
  if (region) await gh(["variable", "set", REGION_VARIABLE, ...scope, "--body", region]);
  await mark(name);
}
