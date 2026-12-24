import { existsSync, readFileSync, statSync } from "node:fs";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { run } from "./cli.js";
import { lines } from "./cli.test-utils.js";
import { type CloudProject, cloudProject } from "./cloudflare.test-utils.js";
import { DOMAIN, FULL, fakeAccount, REPO } from "./cloudflare-api.test-utils.js";
import { cloudflareSetup, configFor, siteName, withDomain, withOwnLimits } from "./cloudflare-setup.js";

let project: CloudProject;
beforeEach(async () => {
  project = await cloudProject();
});
afterEach(() => project.remove());

const TOKEN = "the-token";
const inProject = (file: string) => join(project.dir, file);
const read = (file: string) => readFileSync(inProject(file), "utf8");
const secretsFile = () => inProject("secrets.json");

/** What GitHub gives a step of the workflow. */
const github = () => ({
  GITHUB_ACTIONS: "true",
  GITHUB_REPOSITORY: REPO,
  GITHUB_ENV: inProject("github-env"),
  CLOUDFLARE_API_TOKEN: `${TOKEN}\n`,
  // A repository variable that nobody set.
  CLOUDFLARE_ACCOUNT_ID: "",
});

async function setup(there = {}, env = {}, site = {}) {
  const { fetcher, made } = fakeAccount(there);
  const printed = lines();
  const options = { secretsFile: secretsFile(), fetcher, ...site };
  const result = cloudflareSetup(project.dir, { ...github(), ...env }, printed.out, options);
  await result.catch(() => {});
  return { result, printed, made };
}

describe("cloudflare-setup", () => {
  it("fills in the config of the template, in a form that Wrangler reads", async () => {
    const { result } = await setup();
    expect(await result).toBe(0);
    expect(await project.wrangler.config()).toMatchObject({
      name: "site",
      d1_databases: [{ binding: "DB", database_id: "new-db" }],
      kv_namespaces: [{ binding: "KV", id: "new-kv" }],
      vars: { SITE_REPO: REPO, PUBLIC_URL: "https://site.me.workers.dev", TURNSTILE_SITE_KEY: "new-key" },
    });
  });

  it("gives the next steps the account, the address and a private secrets file, and prints no secret", async () => {
    const { printed } = await setup();
    expect(read("github-env")).toBe("CLOUDFLARE_ACCOUNT_ID=acc\nSITE_URL=https://site.me.workers.dev\n");
    const secrets = JSON.parse(readFileSync(secretsFile(), "utf8"));
    expect(Object.keys(secrets).sort()).toEqual(["PAGEWELL_SECRET", "TURNSTILE_SECRET_KEY"]);
    expect(statSync(secretsFile()).mode & 0o077).toBe(0);
    expect(printed.all).toEqual([
      "Ready: https://site.me.workers.dev, admin: https://site.me.workers.dev/admin",
    ]);
    expect(read("wrangler.jsonc")).not.toContain('"namespace_id": "1001"');
    for (const secret of [TOKEN, ...Object.values<string>(secrets)])
      expect(read("wrangler.jsonc") + read("github-env")).not.toContain(secret);
  });

  it("names every part after one of the repo's sites", async () => {
    const { result, made } = await setup({}, {}, { site: "north" });
    expect(await result).toBe(0);
    expect(await project.wrangler.config()).toMatchObject({
      name: "north",
      d1_databases: [{ database_name: "north", database_id: "new-db" }],
      r2_buckets: [{ bucket_name: "north-media" }],
      vars: { SITE_REPO: REPO, PUBLIC_URL: "https://north.me.workers.dev" },
    });
    expect(made.map(([, body]) => body)).toEqual([
      { name: "north" },
      { name: "north-media" },
      { title: "north" },
      { name: "north", domains: ["north.me.workers.dev"], mode: "managed" },
    ]);
  });

  it("gives a site its own domain, and its admin the address beside it", async () => {
    const { result } = await setup(DOMAIN, {}, { site: "north", domain: "www.shop.test" });
    expect(await result).toBe(0);
    expect(await project.wrangler.config()).toMatchObject({
      name: "north",
      routes: [
        { pattern: "www.shop.test", custom_domain: true },
        { pattern: "admin.shop.test", custom_domain: true },
      ],
      vars: { PUBLIC_URL: "https://www.shop.test", ADMIN_URL: "https://admin.shop.test" },
    });
  });

  it("refuses a site name that is no part of an address, and makes nothing", async () => {
    for (const site of ["North", "north_1", "-north", "north-", "a".repeat(41), 'x", "y": "']) {
      const { result, made } = await setup({}, {}, { site });
      await expect(result).rejects.toMatchObject({ code: 2 });
      expect(made).toEqual([]);
    }
  });

  it("stops before it asks Cloudflare anything when the config has live values", async () => {
    await (await setup()).result;
    const { result, made } = await setup(FULL);
    await expect(result).rejects.toThrow('wrangler.jsonc must have this once: "database_id"');
    expect(made).toEqual([]);
  });

  it("changes nothing on a person's computer", async () => {
    const before = read("wrangler.jsonc");
    const command = ["cloudflare-setup", "--secrets-file", secretsFile()];
    await expect(run(command, project.dir, () => {}, { CLOUDFLARE_API_TOKEN: TOKEN })).rejects.toThrow(
      "runs only in the GitHub workflow",
    );
    expect(read("wrangler.jsonc")).toBe(before);
    expect(existsSync(secretsFile())).toBe(false);
  });

  it("names what is missing", async () => {
    await expect(run(["cloudflare-setup"], project.dir, () => {}, github())).rejects.toMatchObject({
      ...{ code: 2, message: expect.stringContaining("--secrets-file") },
    });
    const noToken = await setup({}, { CLOUDFLARE_API_TOKEN: " " });
    await expect(noToken.result).rejects.toThrow("CLOUDFLARE_API_TOKEN is missing");
  });

  it("is only for a site on Cloudflare", async () => {
    await writeFile(inProject("pagewell.config.ts"), 'export default { platform: "node" };\n');
    const { result, made } = await setup();
    await expect(result).rejects.toThrow('runs on "node"');
    expect(made).toEqual([]);
  });
});

describe("configFor", () => {
  it("never renames a config that lost one of its names", () => {
    expect(() => configFor('{ "name": "site" }', "site", "north")).toThrow(
      'this once: "database_name": "site"',
    );
  });
});

describe("the rate limits of a site", () => {
  const config = '"namespace_id": "1001" "namespace_id": "1002"';
  const ids = (site: string) =>
    [...withOwnLimits(config, site).matchAll(/"namespace_id": "(\d+)"/g)].map(([, id]) => id);

  it("have numbers of their own, the same at every deploy", () => {
    expect(new Set([...ids("north"), ...ids("south"), "1001", "1002"]).size).toBe(6);
    expect(ids("north")).toEqual(ids("north"));
    for (const id of ids("north")) expect(Number.isSafeInteger(Number(id))).toBe(true);
  });
});

describe("withDomain", () => {
  it("never mixes with routes chosen by hand", () => {
    expect(() => withDomain('{ "name": "s", "routes": [] }', "s", "shop.test")).toThrow("has routes already");
  });

  it("stops when it finds no place for the domain", () => {
    expect(() => withDomain('{ "name":"s" }', "s", "shop.test")).toThrow('this once: "name": "s"');
  });
});

describe("siteName", () => {
  const config = (name: string, bucket_name: string) => ({
    ...{ name, vars: {}, dev: {} },
    r2_buckets: [{ binding: "MEDIA", bucket_name }],
  });

  it("needs a name for an address, and the bucket with the name of the site", () => {
    expect(siteName(config("shop", "shop-media"))).toBe("shop");
    expect(() => siteName(config("new", "shop-media"))).toThrow("bucket_name must be new-media");
    expect(() => siteName(config("my_shop", "my_shop-media"))).toThrow("only lowercase letters");
  });
});
