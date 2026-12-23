import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createWorker } from "@pagewell/adapter-cloudflare";
import { createHostResetLink, createSetupLink } from "@pagewell/core";
import { type Db, loginLinks, userRoles, users } from "@pagewell/core/db";
import { createTestDeps } from "@pagewell/core/testing";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { getPlatformProxy } from "wrangler";
import { run } from "./cli.js";
import { lines, TEST_SECRET, tempProject } from "./cli.test-utils.js";
import { type CloudProject, cloudProject, SLOW } from "./cloudflare.test-utils.js";
import { linkStatements } from "./cloudflare-link.js";
import { fakeWrangler } from "./wrangler.test-utils.js";

const removes: (() => Promise<void>)[] = [];
afterAll(async () => {
  for (const remove of removes) await remove();
});

afterEach(() => vi.useRealTimers());

async function pagewell(dir: string, ...argv: string[]) {
  const printed = lines();
  const code = await run(argv, dir, printed.out, {});
  const text = printed.text();
  return { code, text, token: /#token=(\S+)/.exec(text)?.[1] ?? "" };
}

const LOCAL = "http://localhost:8787";
const OWNER = { username: "owner", displayName: "Owner", password: "a long owner password for tests" };

/** Sends one request to the site's Worker, on the database the commands use. */
async function post(dir: string, path: string, body: object): Promise<number> {
  const proxy = await getPlatformProxy({
    configPath: join(dir, "wrangler.jsonc"),
    persist: { path: join(dir, ".wrangler/state/v3") },
  });
  try {
    const worker = createWorker({ platform: { cache: proxy.caches.default as never, log: () => {} } });
    const env = { ...proxy.env, PUBLIC_URL: LOCAL, PAGEWELL_SECRET: TEST_SECRET } as never;
    const headers = { origin: LOCAL, "content-type": "application/json", "cf-connecting-ip": "192.0.2.1" };
    const request = new Request(`${LOCAL}/api/admin/auth${path}`, {
      ...{ method: "POST", headers, body: JSON.stringify(body) },
    });
    const response = await worker.fetch(request, env, { waitUntil: () => {} } as never);
    return response.status;
  } finally {
    await proxy.dispose();
  }
}

// These tests share one database and run in this order.
describe("the owner's links on a local Cloudflare site", () => {
  let cloud: CloudProject;
  beforeAll(async () => {
    cloud = await cloudProject();
    removes.push(cloud.remove);
  }, SLOW);

  it(
    "says what to run while the database has no tables",
    async () => {
      await expect(pagewell(cloud.dir, "setup-link", "--local")).rejects.toThrow(
        /no tables yet\. Run first: npm run dev/,
      );
      await cloud.migrate();
    },
    SLOW,
  );

  it(
    "makes no link when this computer's clock is wrong, and keeps the links of the site",
    async () => {
      await pagewell(cloud.dir, "setup-link", "--local");
      const links = "SELECT id FROM login_links";
      const before = await cloud.wrangler.query(links);
      expect(before).toHaveLength(1);
      for (const minutes of [-6, 6, 60 * 24 * 365]) {
        vi.useFakeTimers({ toFake: ["Date"], now: Date.now() + minutes * 60_000 });
        const failing = pagewell(cloud.dir, "setup-link", "--local");
        await expect(failing).rejects.toThrow(/^No link was made\. The clock of this computer/);
        vi.useRealTimers();
      }
      expect(await cloud.wrangler.query(links)).toEqual(before);
    },
    SLOW,
  );

  it(
    "setup-link makes the owner through the Worker; a new link ends the older one",
    async () => {
      const older = await pagewell(cloud.dir, "setup-link", "--local");
      const link = await pagewell(cloud.dir, "setup-link", "--local");
      expect(link.code).toBe(0);
      expect(link.text).toContain(`${LOCAL}/admin/setup#token=`);
      expect(await post(cloud.dir, "/setup", { token: older.token, ...OWNER })).toBe(401);
      expect(await post(cloud.dir, "/setup", { token: link.token, ...OWNER })).toBe(201);
      const again = await pagewell(cloud.dir, "setup-link", "--local");
      expect(again).toMatchObject({ code: 1, token: "" });
      expect(again.text).toMatch(/has an owner already.*reset-owner --local/);
    },
    SLOW,
  );

  it(
    "reset-owner sets a new password through the Worker and is in the audit log",
    async () => {
      await cloud.wrangler.query(
        "INSERT INTO users (id, username, display_name, created_at) VALUES ('writer', 'writer', 'Writer', '2026-01-02')",
      );
      const noOwner = pagewell(cloud.dir, "reset-owner", "--username", "writer", "--local");
      await expect(noOwner).rejects.toThrow("No active owner with this username");
      const link = await pagewell(cloud.dir, "reset-owner", "--local");
      expect(link.text).toContain(`${LOCAL}/admin/login/set-password#token=`);
      const password = "another long owner password for tests";
      expect(await post(cloud.dir, "/password/set", { token: link.token, password })).toBe(200);
      expect(await post(cloud.dir, "/password/set", { token: link.token, password })).toBe(401);
      const rows = await cloud.wrangler.query("SELECT action FROM audit_log ORDER BY created_at");
      expect(rows).toContainEqual({ action: "auth.host_reset_link" });
    },
    SLOW,
  );
});

describe("the owner's links on a live Cloudflare site", () => {
  /** A site without an owner. Its Wrangler answers `state` when asked what happened, and keeps what it was given. */
  async function liveProject(publicUrl: string, state?: { done: number; owners: number; clock: number }) {
    const p = await tempProject('export default { platform: "cloudflare" };\n');
    removes.push(p.remove);
    const log = join(p.dir, "log.txt");
    await writeFile(log, "");
    await fakeWrangler(
      p.dir,
      `const fs = require("node:fs");
       const args = process.argv.slice(2);
       const file = args[args.indexOf("--file") + 1];
       fs.appendFileSync(${JSON.stringify(log)}, args.join(" ") + "\\n");
       if (args.includes("--file")) fs.appendFileSync(${JSON.stringify(log)}, fs.readFileSync(file, "utf8"));
       else console.log(JSON.stringify([{
         results: args.join(" ").includes("AS done") ? ${JSON.stringify(state ? [state] : [])} : [],
       }]));`,
      { vars: { PUBLIC_URL: publicUrl }, dev: {} },
    );
    return { dir: p.dir, log: () => readFile(log, "utf8") };
  }

  it("uses the public address, and gives Wrangler the hash of the token only", async () => {
    const arrived = { done: 1, owners: 1, clock: 1 };
    const { dir, log } = await liveProject("https://site.example/", arrived);
    const { text, token } = await pagewell(dir, "setup-link", "--remote");
    expect(text).toContain(`https://site.example/admin/setup#token=${token}`);
    expect(text.split(token)).toHaveLength(2);
    const given = await log();
    const hash = createHash("sha256").update(token).digest("hex");
    // The file holds every text as the hex of its bytes.
    expect(given).toContain(Buffer.from(hash).toString("hex"));
    expect(given).not.toContain(token);
    expect(given).not.toContain(Buffer.from(token).toString("hex"));
    expect(given).not.toContain("--local");
  });

  it("prints no link when it did not arrive, and says why", async () => {
    const lost = await liveProject("https://site.example");
    await expect(pagewell(lost.dir, "setup-link", "--remote")).rejects.toThrow(
      /^No link was made\. It did not arrive on the site\.\nRun the same command again\.$/,
    );
    const changed = await liveProject("https://site.example", { done: 0, owners: 0, clock: 1 });
    await expect(pagewell(changed.dir, "setup-link", "--remote")).rejects.toThrow(
      /^No link was made\. The owner account of the site changed in the meantime/,
    );
  });

  it("refuses an address that is not the site's own", async () => {
    for (const url of ["https://example.com", "http://localhost:8787", "site.example", ""]) {
      const { dir, log } = await liveProject(url);
      await expect(pagewell(dir, "setup-link", "--remote")).rejects.toThrow(/PUBLIC_URL/);
      expect(await log()).toBe("");
    }
  });
});

describe("the flags of the owner's links", () => {
  it("asks which site is meant, and takes no target on Node", async () => {
    const cloud = await tempProject('export default { platform: "cloudflare" };\n');
    const node = await tempProject();
    removes.push(cloud.remove, node.remove);
    for (const command of ["setup-link", "reset-owner"]) {
      await expect(pagewell(cloud.dir, command)).rejects.toMatchObject({
        ...{ code: 2, message: expect.stringMatching(/--remote .* or --local/) },
      });
      await expect(pagewell(node.dir, command, "--remote")).rejects.toMatchObject({ code: 2 });
      await expect(pagewell(cloud.dir, command, "--local", "--remote")).rejects.toThrow(/not both/);
    }
    await expect(pagewell(node.dir, "import", "e.json", "--remote")).rejects.toMatchObject({ code: 2 });
  });
});

describe("linkStatements", () => {
  const [ANN, BO] = ["01JD0000000000000000000001", "01JD0000000000000000000002"] as const;
  const stopped = { cause: { message: expect.stringMatching(/malformed JSON/) } };

  /** A database with these active owners, at the time of now. */
  async function siteWith(...owners: string[]) {
    const { deps, clock } = await createTestDeps();
    clock.set(new Date().toISOString());
    for (const id of owners) await addOwner(deps.db, id);
    return deps;
  }

  async function addOwner(db: Db, id: string) {
    const createdAt = new Date().toISOString();
    await db.insert(users).values({ id, username: `owner-${id.at(-1)}`, displayName: "Owner", createdAt });
    await db.insert(userRoles).values({ userId: id, roleId: "owner" });
  }

  /** The statements of a reset link for Ann, made on another database. */
  async function resetForAnn() {
    const copy = await siteWith(ANN);
    await createHostResetLink(copy);
    return (await linkStatements(copy.db)).statements as [string, ...string[]];
  }

  it("stops a setup link once the site has an owner", async () => {
    const deps = await siteWith();
    const { db } = deps;
    await createSetupLink(deps);
    const [guard] = (await linkStatements(db)).statements as [string];
    await db.run(guard);
    await addOwner(db, ANN);
    await expect(db.run(guard)).rejects.toMatchObject(stopped);
  });

  it("stops a reset link when that person is no active owner any more, also while another one is", async () => {
    const [guard] = await resetForAnn();
    const { db } = await siteWith(ANN, BO);
    await db.run(guard);
    await db.run(`UPDATE users SET status = 'disabled' WHERE id = '${ANN}'`);
    await expect(db.run(guard)).rejects.toMatchObject(stopped);
    await db.run(`UPDATE users SET status = 'active' WHERE id = '${ANN}'`);
    await db.run(`DELETE FROM user_roles WHERE user_id = '${ANN}'`);
    await expect(db.run(guard)).rejects.toMatchObject(stopped);
  });

  it("removes the older link of its kind and expired ones, and keeps a live one of another kind", async () => {
    const statements = await resetForAnn();
    const { db } = await siteWith(ANN);
    const at = (minutes: number) => new Date(Date.now() + minutes * 60_000).toISOString();
    const link = (id: string, purpose: "host_reset" | "invite" | "login", minutes: number) => ({
      ...{ id, purpose, userId: ANN, tokenHash: id, createdAt: at(-60), expiresAt: at(minutes) },
    });
    await db
      .insert(loginLinks)
      .values([link("older", "host_reset", 1), link("expired", "invite", -1), link("live", "login", 1)]);
    for (const statement of statements) await db.run(statement);
    const left = await db
      .select({ purpose: loginLinks.purpose, tokenHash: loginLinks.tokenHash })
      .from(loginLinks);
    expect(left).toHaveLength(2);
    expect(left).toContainEqual({ purpose: "login", tokenHash: "live" });
    expect(left.map((one) => one.tokenHash)).not.toContain("older");
  });
});
