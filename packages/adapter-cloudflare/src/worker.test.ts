import { memoryPageCache } from "@pagewell/core/ports";
import { afterEach, describe, expect, it } from "vitest";
import { applyCoreMigrations, type LocalSite, localSite } from "./local.test-utils.js";
import { clientIpOf, createWorker } from "./worker.js";

let site: LocalSite | undefined;
afterEach(async () => {
  await site?.dispose();
  site = undefined;
});

async function start(migrated = true) {
  site = await localSite();
  if (migrated) await applyCoreMigrations(site.env);
  const lines: string[] = [];
  const worker = createWorker({
    platform: { cache: site.cache, log: (_level, line) => void lines.push(line) },
  });
  const get = (path: string, init?: RequestInit) =>
    worker.fetch(
      new Request(`http://localhost:8787${path}`, init),
      site?.env as LocalSite["env"],
      (site as LocalSite).ctx,
    );
  return { site, worker, get, lines };
}

describe("createWorker on local bindings", () => {
  it("answers 503 and names the pending migrations in the log until they are applied", async () => {
    const { get, site, lines } = await start(false);
    expect((await get("/")).status).toBe(503);
    expect(lines.join("\n")).toContain("core/0000_baseline");
    await applyCoreMigrations(site.env);
    expect((await get("/api/admin/health")).status).toBe(200);
  });

  it("answers the admin API and the site once the migrations are applied", async () => {
    const { get } = await start();
    const health = await get("/api/admin/health");
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ status: "ok" });
    expect((await get("/")).status).toBeLessThan(500);
  });

  it("serves the admin app and the page scripts from the assets binding", async () => {
    const { get } = await start();
    const admin = await get("/admin/pages");
    expect(await admin.text()).toContain("<pw-root>");
    expect(admin.headers.get("content-security-policy")).toContain("script-src 'self'");
    expect(await (await get("/ui.js")).text()).toBe("export {};\n");
  });

  it("answers 503 and logs the reason when a setting is missing", async () => {
    const { get, site, lines } = await start();
    site.env = { ...site.env, PAGEWELL_SECRET: "" };
    const res = await get("/");
    expect(res.status).toBe(503);
    expect(await res.text()).not.toContain("PAGEWELL_SECRET");
    expect(lines.join("\n")).toContain("PAGEWELL_SECRET is missing");
  });

  it("refuses a request from the web when PUBLIC_URL was left on localhost", async () => {
    const { worker, site, lines } = await start();
    for (const url of ["https://site.example/", "https://site.example/api/admin/auth/me"]) {
      expect((await worker.fetch(new Request(url), site.env, site.ctx)).status).toBe(503);
    }
    expect(lines.join("\n")).toContain("set it to the site's https address");
    for (const host of ["127.0.0.1", "[::1]"]) {
      const local = new Request(`http://${host}:8787/api/admin/health`);
      expect((await worker.fetch(local, site.env, site.ctx)).status).toBe(200);
    }
  });

  it("shows the stored pages, also right after a start, while the database refuses reads", async () => {
    const { site } = await start();
    const cache = memoryPageCache();
    const fresh = () => createWorker({ platform: { cache, log: () => {} } });
    const get = (worker: ReturnType<typeof fresh>, path: string) =>
      worker.fetch(new Request(`http://localhost:8787${path}`), site.env, site.ctx);
    expect((await get(fresh(), "/robots.txt")).status).toBe(200);
    await site.ctx.settle();
    const refuse = () => {
      throw new Error("D1_ERROR: Your account has exceeded D1's free tier daily read limit");
    };
    const statement = { bind: () => statement, all: refuse, raw: refuse, run: refuse, first: refuse };
    site.env = { ...site.env, DB: { prepare: () => statement, batch: refuse, exec: refuse } };
    const res = await get(fresh(), "/robots.txt");
    expect(res.status).toBe(200);
    expect(res.headers.get("x-cache")).toBe("stale");
    expect((await get(fresh(), "/en/never/")).status).toBe(500);
  });

  it("runs the background jobs on a cron run", async () => {
    const { worker, site } = await start();
    await expect(
      worker.scheduled({ cron: "*/5 * * * *", scheduledTime: Date.now() }, site.env, site.ctx),
    ).resolves.toBeUndefined();
  });
});

describe("D1 queries per request", () => {
  const MAX_QUERIES = 50;

  it(`stays under ${MAX_QUERIES}, the isolate's first request with its migration check included`, async () => {
    const { get, site } = await start();
    let queries = 0;
    const db = site.env.DB;
    site.env = {
      ...site.env,
      DB: {
        ...db,
        prepare: (sql: string) => {
          queries++;
          return db.prepare(sql);
        },
        batch: db.batch.bind(db),
        exec: db.exec.bind(db),
      },
    };
    const counted = async (path: string) => {
      queries = 0;
      expect((await get(path)).status).toBeLessThan(500);
      return queries;
    };
    const counts = {
      first: await counted("/"),
      home: await counted("/fa/"),
      health: await counted("/api/admin/health"),
    };
    if (process.env.PAGEWELL_PRINT_BUDGET) console.log("D1 queries per request", counts);
    expect(Math.max(...Object.values(counts))).toBeLessThan(MAX_QUERIES);
    expect(counts.health).toBe(1);
  });
});

describe("clientIpOf", () => {
  it("reads CF-Connecting-IP and ignores anything that is not an address", () => {
    const req = (ip?: string) =>
      new Request("https://example.com/", ip ? { headers: { "cf-connecting-ip": ip } } : {});
    expect(clientIpOf(req("203.0.113.9"))).toBe("203.0.113.9");
    expect(clientIpOf(req("2001:db8::1"))).toBe("2001:db8::1");
    expect(clientIpOf(req("<script>"))).toBeUndefined();
    expect(clientIpOf(req())).toBeUndefined();
  });
});
