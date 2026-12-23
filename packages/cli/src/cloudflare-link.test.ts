import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { createWorker } from "@pagewell/adapter-cloudflare";
import { createSetupLink } from "@pagewell/core";
import { userRoles, users } from "@pagewell/core/db";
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
  /** A project whose Wrangler answers `rows` to every query and keeps what it was given. */
  async function liveProject(publicUrl: string, rows: object[]) {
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
       else console.log(JSON.stringify([{ results: ${JSON.stringify(rows)} }]));`,
      { vars: { PUBLIC_URL: publicUrl }, dev: {} },
    );
    return { dir: p.dir, log: () => readFile(log, "utf8") };
  }

  it("uses the public address, and gives Wrangler the hash of the token only", async () => {
    // One row that answers both questions: an account that is no owner, and the link has arrived.
    const account = { id: "01JD0000000000000000000001", username: "writer", email: null };
    const answer = { ...account, createdAt: "2026-01-02T00:00:00.000Z", owner: 0, done: 1 };
    const { dir, log } = await liveProject("https://site.example/", [answer]);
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
    const lost = await liveProject("https://site.example", []);
    await expect(pagewell(lost.dir, "setup-link", "--remote")).rejects.toThrow(
      /^No link was made\. It did not arrive on the site\.\nRun the same command again\.$/,
    );
    const account = { id: "01JD0000000000000000000001", username: "writer", email: null };
    const answer = { ...account, createdAt: "2026-01-02T00:00:00.000Z", owner: 0 };
    const state = { done: 0, owners: 0, clock: 1 };
    const changed = await liveProject("https://site.example", [{ ...answer, ...state }]);
    await expect(pagewell(changed.dir, "setup-link", "--remote")).rejects.toThrow(
      /^No link was made\. The owner account of the site changed in the meantime/,
    );
  });

  it("refuses an address that is not the site's own", async () => {
    for (const url of ["https://example.com", "http://localhost:8787", "site.example", ""]) {
      const { dir, log } = await liveProject(url, []);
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
  it("starts with a statement that stops once the site has an owner", async () => {
    const { deps, clock } = await createTestDeps();
    clock.set(new Date().toISOString());
    await createSetupLink(deps);
    const [guard] = (await linkStatements(deps.db)).statements as [string];
    await deps.db.run(guard);
    const id = "01JD0000000000000000000001";
    await deps.db
      .insert(users)
      .values({ id, username: "owner", displayName: "Owner", createdAt: deps.clock.now() });
    await deps.db.insert(userRoles).values({ userId: id, roleId: "owner" });
    await expect(deps.db.run(guard)).rejects.toMatchObject({
      cause: { message: expect.stringMatching(/malformed JSON/) },
    });
  });
});
