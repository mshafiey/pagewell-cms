import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lines, tempProject } from "./cli.test-utils.js";
import { ACCOUNT, fakeAccount, REPO, workerOf } from "./cloudflare-api.test-utils.js";
import type { Gh } from "./github.js";
import { type SiteCommand, siteCommand } from "./sites.js";

const TOKEN = "the-token";
const LINK = "https://north.me.workers.dev/admin/setup#t=abc";

type Fake = {
  sites?: string[];
  login?: string;
  isPrivate?: boolean;
  rules?: string[];
  /** The site whose run fails. */
  bad?: string;
};

/** GitHub as `gh` shows it: Environments, their variables and the runs of "go live". */
function fakeGh({ sites = [], login = "me", isPrivate = true, rules = [], bad }: Fake = {}) {
  const calls: { args: string; input: string | undefined }[] = [];
  const started: { action: string; site: string }[] = [];
  const answer = (args: readonly string[]): unknown => {
    const line = args.join(" ");
    if (line.startsWith("repo view")) return { nameWithOwner: REPO, isPrivate };
    if (line.includes("--method POST")) return rules.push("main");
    if (line.includes("deployment-branch-policies"))
      return { branch_policies: rules.map((name) => ({ name })) };
    // "preview" is an Environment that is no site.
    if (line.includes("environments?"))
      return { total_count: sites.length + 1, environments: ["preview", ...sites].map((name) => ({ name })) };
    const env = /environments\/([^/]+)\/variables/.exec(line)?.[1];
    if (env) return { variables: env === "preview" ? [] : [{ name: "PAGEWELL_SITE", value: env }] };
    if (line.startsWith("run list"))
      return started.map((_, i) => ({ databaseId: i + 1, url: `https://github.test/runs/${i + 1}` }));
    if (line.includes("--json status")) {
      const run = started[Number(args[2]) - 1];
      return { status: "completed", conclusion: run?.site === bad ? "failure" : "success" };
    }
    return {};
  };
  const gh: Gh = async (args, input) => {
    calls.push({ args: args.join(" "), input });
    if (args[1] === "user") return `${login}\n`;
    if (args[0] === "workflow") {
      const input = (key: string) => args.find((a) => a.startsWith(`${key}=`))?.slice(key.length + 1) ?? "";
      started.push({ action: input("action"), site: input("site") });
      return "";
    }
    if (args.includes("--log"))
      return `site\tFirst login\tT Open this link once to make the owner account (valid)\nsite\tFirst login\tT   ${LINK}\n`;
    return JSON.stringify(answer(args));
  };
  const changes = () =>
    calls.filter(({ args }) => /--method|secret set|variable set|workflow run/.test(args)).map((c) => c.args);
  return { gh, calls, started, changes };
}

let project: Awaited<ReturnType<typeof tempProject>>;
beforeEach(async () => {
  project = await tempProject('export default { platform: "cloudflare" };\n');
});
afterEach(() => project.remove());

type Setup = { github?: Fake; account?: Record<string, unknown>; answers?: string[] };
async function site(command: SiteCommand, { github, account, answers = [TOKEN, "y"] }: Setup = {}) {
  const fake = fakeGh(github);
  const printed = lines();
  const { fetcher, made } = fakeAccount(account);
  const left = [...answers];
  const tools = { gh: fake.gh, ask: async () => left.shift() ?? "", fetcher, wait: async () => {} };
  const result = siteCommand(project.dir, printed.out, command, tools);
  await result.catch(() => {});
  return { ...fake, result, printed, made };
}
const NORTH = { action: "add", site: "north" };

describe("pagewell site add", () => {
  it("saves the site, deploys it and shows the first login link", async () => {
    const { result, started, printed, changes } = await site(NORTH);
    expect(await result).toBe(0);
    expect(started).toEqual([
      { action: "deploy", site: "north" },
      { action: "first login", site: "north" },
    ]);
    expect(printed.text()).toContain("https://north.me.workers.dev\n");
    expect(printed.all.at(-1)).toBe(`  ${LINK}`);
    // Only main may use the Environment before the token is in it; the mark of a finished site comes last.
    expect(changes().map((c) => c.split(" ").slice(0, 3).join(" "))).toEqual([
      "api --method PUT",
      "api --method POST",
      "secret set CLOUDFLARE_API_TOKEN",
      "variable set PAGEWELL_SITE",
      ...["workflow run go-live.yml", "workflow run go-live.yml"],
    ]);
  });

  it("gives the token to gh through stdin only and never prints it", async () => {
    const { calls, printed } = await site(NORTH);
    expect(calls.filter((c) => c.input === TOKEN).map((c) => c.args)).toEqual([
      `secret set CLOUDFLARE_API_TOKEN --env north --repo ${REPO}`,
    ]);
    expect(printed.text() + calls.map((c) => c.args).join()).not.toContain(TOKEN);
  });

  it("changes nothing without a yes, or for a site that is there", async () => {
    const no = await site(NORTH, { answers: [TOKEN, ""] });
    await expect(no.result).rejects.toThrow("Nothing was changed");
    const twice = await site(NORTH, { github: { sites: ["north"] } });
    await expect(twice.result).rejects.toThrow("pagewell site deploy north");
    expect([...no.changes(), ...no.made, ...twice.changes()]).toEqual([]);
  });

  it("changes nothing when the Cloudflare account is not ready", async () => {
    const problems = {
      denied: { [`${ACCOUNT}/r2/buckets`]: "denied" },
      "was not made by": { [`${ACCOUNT}/workers/scripts/north/settings`]: workerOf("me/other") },
      "more than one account": { "/accounts": [{ id: "acc" }, { id: "two" }] },
    };
    for (const [message, account] of Object.entries(problems)) {
      const { result, changes, made } = await site(NORTH, { account });
      await expect(result).rejects.toThrow(message);
      expect([...changes(), ...made]).toEqual([]);
    }
  });

  it("keeps the token out of an Environment that other branches may use", async () => {
    const { result, calls } = await site(NORTH, { github: { rules: ["main", "dev"] } });
    await expect(result).rejects.toThrow("other branches than main");
    expect(calls.some((c) => c.input === TOKEN)).toBe(false);
  });

  it("is only for the owner of a private repo", async () => {
    const other = await site(NORTH, { github: { login: "someone" } });
    await expect(other.result).rejects.toThrow("gh is signed in as someone");
    const open = await site(NORTH, { github: { isPrivate: false } });
    await expect(open.result).rejects.toThrow("is public");
    expect([...other.changes(), ...open.changes()]).toEqual([]);
  });
});

describe("pagewell site list, deploy and login", () => {
  const github = { sites: ["west", "north", "south"] };

  it("lists the sites and no other Environment", async () => {
    expect((await site({ action: "list" }, { github })).printed.all).toEqual(["north", "south", "west"]);
    expect((await site({ action: "list" })).printed.text()).toContain("No sites yet");
  });

  it("deploys every site one by one and stops at the first that fails", async () => {
    const all = { action: "deploy", all: true };
    expect((await site(all, { github })).started.map((run) => run.site)).toEqual(["north", "south", "west"]);
    const { result, started } = await site(all, { github: { ...github, bad: "south" } });
    await expect(result).rejects.toThrow('south ended with "failure": https://github.test/runs/2');
    expect(started.map((run) => run.site)).toEqual(["north", "south"]);
  });

  it("starts nothing for a name with a typo", async () => {
    for (const action of ["deploy", "login"]) {
      const { result, started } = await site({ action, site: "nort" }, { github });
      await expect(result).rejects.toThrow('has no site "nort". Its sites: north, south, west.');
      expect(started).toEqual([]);
    }
  });

  it("exits 2 on wrong use, before it asks GitHub", async () => {
    const wrong = [
      {},
      { action: "remove", site: "north" },
      { action: "deploy" },
      { action: "deploy", site: "north", all: true },
      { action: "add", site: "../x" },
    ];
    for (const command of wrong) {
      const { result, calls } = await site(command, { github });
      await expect(result).rejects.toMatchObject({ code: 2 });
      expect(calls).toEqual([]);
    }
  });
});
