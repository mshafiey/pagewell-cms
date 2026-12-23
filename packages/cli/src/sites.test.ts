import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { lines, tempProject } from "./cli.test-utils.js";
import { ACCOUNT, DOMAIN, fakeAccount, REPO, workerOf } from "./cloudflare-api.test-utils.js";
import type { Gh } from "./github.js";
import { type SiteCommand, siteCommand } from "./sites.js";

const TOKEN = "the-token";
const LINK = "https://north.me.workers.dev/admin/setup#t=abc";

type Rule = { name: string; type?: string };
type Fake = {
  sites?: string[];
  /** Other Environments, with their `PAGEWELL_SITE`. */
  others?: Record<string, string>;
  login?: string;
  isPrivate?: boolean;
  rules?: Rule[];
  /** The secrets of the repo itself. */
  secrets?: string[];
  /** The site whose run fails. */
  bad?: string;
};

/** GitHub as `gh` shows it: Environments, their variables and the runs of "go live". */
function fakeGh({
  sites = [],
  others = {},
  login = "me",
  isPrivate = true,
  rules = [],
  secrets = [],
  bad,
}: Fake = {}) {
  const calls: { args: string; input: string | undefined }[] = [];
  const started: { action: string; site: string }[] = [];
  // "preview" is an Environment that is no site.
  const marks: Record<string, string> = {
    ...{ preview: "", ...others },
    ...Object.fromEntries(sites.map((name) => [name, name])),
  };
  const dispatch = (input = "{}") => {
    const id = started.push(JSON.parse(input).inputs);
    return { workflow_run_id: id, html_url: `https://github.test/runs/${id}` };
  };
  const statusOf = (id: string) => ({
    status: "completed",
    conclusion: started[Number(id) - 1]?.site === bad ? "failure" : "success",
  });
  const answers: [RegExp, (found: RegExpExecArray, input?: string) => unknown][] = [
    [/^repo view/, () => ({ nameWithOwner: REPO, isPrivate })],
    [/^api user/, () => login],
    [/^secret list/, () => secrets.map((name) => ({ name }))],
    [/POST \S+\/dispatches/, (_, input) => dispatch(input)],
    [/POST \S+-policies/, (_, input) => rules.push(JSON.parse(input ?? ""))],
    [/-policies$/, () => ({ branch_policies: rules })],
    [/environments\/([^/]+)\/variables/, ([, name = ""]) => marks[name] ?? ""],
    [/environments\?/, () => Object.keys(marks).join("\n")],
    [/^run view (\d+) .*--json/, ([, id = ""]) => statusOf(id)],
    [
      /^run view .*--log/,
      () => `s\tT Open this link once to make the owner account (valid)\ns\tT   ${LINK}\n`,
    ],
  ];
  const gh: Gh = async (args, input) => {
    const line = args.join(" ");
    calls.push({ args: line, input });
    for (const [pattern, reply] of answers) {
      const found = pattern.exec(line);
      const answer = found && reply(found, input);
      if (found) return typeof answer === "string" ? answer : JSON.stringify(answer);
    }
    return "";
  };
  const changes = () =>
    calls.filter(({ args }) => /--method|secret set|variable set/.test(args)).map((c) => c.args);
  return { gh, calls, started, changes };
}

let project: Awaited<ReturnType<typeof tempProject>>;
beforeEach(async () => {
  project = await tempProject('export default { platform: "cloudflare" };\n');
});
afterEach(() => project.remove());

type Setup = {
  github?: Fake;
  account?: Record<string, unknown>;
  answers?: string[];
  timeZone?: string;
};
async function site(
  command: SiteCommand,
  { github, account, answers = [TOKEN, "y"], timeZone = "UTC" }: Setup = {},
) {
  const fake = fakeGh(github);
  const printed = lines();
  const { fetcher, made } = fakeAccount(account);
  const left = [...answers];
  const ask = async () => left.shift() ?? "";
  const tools = { gh: fake.gh, ask, fetcher, timeZone, wait: async () => {} };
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
    expect(changes()).toEqual([
      `api --method PUT repos/${REPO}/environments/north --input -`,
      `variable set PAGEWELL_SITE --env north --repo ${REPO} --body (unfinished)`,
      `api --method POST repos/${REPO}/environments/north/deployment-branch-policies --input -`,
      `secret set CLOUDFLARE_API_TOKEN --env north --repo ${REPO}`,
      `variable set PAGEWELL_SITE --env north --repo ${REPO} --body north`,
      ...Array(2).fill(`api --method POST repos/${REPO}/actions/workflows/go-live.yml/dispatches --input -`),
    ]);
  });

  it("saves the region near this computer, or the one it is told", async () => {
    const saved = (region: string) =>
      `variable set PAGEWELL_REGION --env north --repo ${REPO} --body ${region}`;
    const near = await site(NORTH, { timeZone: "Europe/Berlin" });
    await near.result;
    expect(near.changes()).toContain(saved("weur"));
    const told = await site({ ...NORTH, region: "apac" }, { timeZone: "Europe/Berlin" });
    await told.result;
    expect(told.changes()).toContain(saved("apac"));
    await expect((await site({ ...NORTH, region: "mars" })).result).rejects.toThrow("A region is one of");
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

  it("keeps the token out of an Environment that anything but the branch main may use", async () => {
    const main = { name: "main", type: "branch" };
    for (const rules of [
      [main, { name: "dev", type: "branch" }],
      [{ name: "main", type: "tag" }],
      [{ name: "main" }],
    ]) {
      const { result, calls } = await site(NORTH, { github: { rules } });
      await expect(result).rejects.toThrow("must allow the branch main only");
      expect(calls.some((c) => c.input === TOKEN)).toBe(false);
    }
  });

  it("never touches an Environment that is not a site, also in upper case", async () => {
    const taken: Record<string, string>[] = [{ north: "" }, { North: "" }, { north: "other" }];
    for (const others of taken) {
      const { result, changes } = await site(NORTH, { github: { others } });
      await expect(result).rejects.toThrow("that is not a site");
      expect(changes()).toEqual([]);
    }
  });

  it("goes on with a site that an earlier run did not finish", async () => {
    const { result, started } = await site(NORTH, { github: { others: { north: "(unfinished)" } } });
    expect(await result).toBe(0);
    expect(started).toHaveLength(2);
  });

  it("uses the token of the repo when there is one, and asks for none", async () => {
    const github = { secrets: ["CLOUDFLARE_API_TOKEN"] };
    const { result, changes, started } = await site(
      { ...NORTH, domain: "shop.test" },
      { github, answers: ["y"] },
    );
    expect(await result).toBe(0);
    expect(changes().filter((c) => c.startsWith("secret"))).toEqual([]);
    expect(changes()).toContain(
      `variable set PAGEWELL_SITE_DOMAIN --env north --repo ${REPO} --body shop.test`,
    );
    expect(started).toHaveLength(2);
  });

  it("checks the domain in the site's account before it saves anything", async () => {
    const account = { ...DOMAIN, "/zones/z/dns_records": [{ type: "CNAME" }] };
    const { result, changes } = await site({ ...NORTH, domain: "shop.test" }, { account });
    await expect(result).rejects.toThrow("another website may use it");
    expect(changes()).toEqual([]);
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

  it("saves a new domain for one site and deploys that site", async () => {
    const command = { action: "domain", site: "north", domain: "shop.test" };
    const { result, changes, started } = await site(command, { github });
    expect(await result).toBe(0);
    expect(changes()[0]).toBe(
      `variable set PAGEWELL_SITE_DOMAIN --env north --repo ${REPO} --body shop.test`,
    );
    expect(started).toEqual([{ action: "deploy", site: "north" }]);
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
      { action: "domain", site: "north" },
      { action: "domain", site: "north", domain: "https://shop.test/" },
      { action: "deploy", site: "north", domain: "shop.test" },
    ];
    for (const command of wrong) {
      const { result, calls } = await site(command, { github });
      await expect(result).rejects.toMatchObject({ code: 2 });
      expect(calls).toEqual([]);
    }
  });
});
