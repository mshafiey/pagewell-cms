import { createPost, transitionPost, updateSettings } from "@pagewell/core";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { WEEKLY_KEY } from "./jobs.js";
import { addPost, doc, testSite } from "./public/public.test-utils.js";
import { createServer } from "./server.js";

describe("createServer: one host", () => {
  it("sends admin paths to the admin app and the rest to the site", async () => {
    const site = await testSite(["en"]);
    const health = await site.call("GET", "/api/admin/health");
    expect(await health.json()).toEqual({ status: "ok" });
    expect(health.headers.get("content-security-policy")).toContain("default-src 'none'");
    const meta = await site.call("GET", "/.well-known/oauth-authorization-server", { origin: null });
    expect(meta.status).toBe(200);
    const page = await site.call("GET", "/en/");
    expect(page.headers.get("content-type")).toContain("text/html");
    expect(page.headers.get("content-security-policy")).toContain("default-src 'self'");
    // `/api/administrator` is not the admin API: the site's API answers it.
    expect((await site.call("GET", "/api/administrator")).headers.get("x-request-id")).toBeNull();
  });

  it("refuses real content while the sample site is on", async () => {
    const site = await testSite(["en"]);
    // The sample photos: a WebP header is enough here.
    const webp = new TextEncoder().encode("RIFF\0\0\0\0WEBPVP8 ");
    site.platform.assets = { read: async () => webp.slice().buffer };
    const started = await site.call("POST", "/api/admin/sandbox/start", {
      cookie: site.cookie,
      body: { preset: "personal" },
    });
    expect(started.status).toBe(200);
    const made = await site.call("POST", "/api/admin/posts", {
      cookie: site.cookie,
      body: { translations: [{ locale: "en", title: "Real", slug: "real", body: doc("Real") }] },
    });
    expect(made.status).toBe(409);
  });
});

describe("runJobs", () => {
  it("publishes due posts on every run and the weekly jobs once a week, one per quiet run", async () => {
    const site = await testSite(["en"]);
    const { platform, deps, owner } = site;
    const post = await createPost(deps, owner, {
      translations: [{ locale: "en", title: "Later", slug: "later", body: doc("Soon") }],
    });
    const publishAt = new Date(Date.parse(platform.clock.now()) + 60_000).toISOString();
    await transitionPost(deps, owner, post.id, { to: "scheduled", publishAt });
    expect((await site.call("GET", "/en/later/")).status).toBe(404);
    platform.clock.advance(120_000);
    const server = createServer();
    const first = await server.runJobs(platform);
    expect(first).toEqual({
      ran: ["publish due content", "rebuild search index", "send webhooks", "make missing photo copies"],
      failed: [],
    });
    expect((await site.call("GET", "/en/later/")).status).toBe(200);
    const weekly = [];
    for (let run = 0; run < 4; run++) weekly.push((await server.runJobs(platform)).ran.slice(5));
    expect(weekly).toEqual([
      ["weekly backup"],
      ["purge old trash"],
      ["purge old audit"],
      ["purge deleted media"],
    ]);
    expect(await platform.kv.get(WEEKLY_KEY)).not.toBeNull();
    expect((await server.runJobs(platform)).ran).toEqual([
      "publish due content",
      "rebuild search index",
      "send webhooks",
      "make missing photo copies",
      "tell the search engines",
    ]);
    platform.clock.advance(8 * 24 * 3600 * 1000);
    expect((await server.runJobs(platform)).ran).toContain("weekly backup");
  });

  it("puts plugin hooks on the jobs' bus: a scheduled post going live reaches them", async () => {
    const site = await testSite(["en"]);
    const { platform, deps, owner } = site;
    const seen: string[] = [];
    const watcher = definePlugin({
      id: "watcher",
      version: "1.0.0",
      requires: "^0.1.0",
      plan: "free",
      about: { name: "Watcher", what: "Watches.", adds: "nothing.", icon: "grid" },
      permissions: [],
      setup: (ctx) => ctx.hooks.on("content:afterPublish", (event) => void seen.push(event.id)),
    });
    const server = createServer({ plugins: createPluginRegistry([watcher]) });
    await updateSettings(deps, owner, { plugins: { watcher: "on" } });
    const post = await createPost(deps, owner, {
      translations: [{ locale: "en", title: "Later", slug: "later", body: doc("Soon") }],
    });
    const publishAt = new Date(Date.parse(platform.clock.now()) + 60_000).toISOString();
    await transitionPost(deps, owner, post.id, { to: "scheduled", publishAt });
    platform.clock.advance(120_000);
    await server.runJobs(platform);
    expect(seen).toEqual([post.id]);
  });

  it("starts the weekly round again an hour later when a core weekly job fails", async () => {
    const site = await testSite(["en"]);
    await addPost(site, "en", "hello");
    const broken = {
      ...site.platform,
      storage: { ...site.platform.storage, put: () => Promise.reject(new Error("disk full")) },
    };
    const server = createServer();
    await server.runJobs(broken); // the search index takes the new post
    const report = await server.runJobs(broken);
    expect(report.failed).toEqual(["weekly backup"]);
    expect(report.ran).toContain("send webhooks");
    expect((await server.runJobs(site.platform)).ran).not.toContain("purge old trash");
    site.platform.clock.advance(3601 * 1000);
    expect((await server.runJobs(site.platform)).ran).toContain("weekly backup");
  });
});
