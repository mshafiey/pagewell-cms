import {
  createPage,
  createPost,
  DUE_PER_RUN,
  emptyTrash,
  TRASH_BATCH,
  TRASH_KEEP_DAYS,
  transitionPage,
  transitionPost,
  trashPost,
} from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { WEEKLY_KEY } from "./jobs.js";
import { doc, type TestSite, testSite } from "./public/public.test-utils.js";
import { createServer } from "./server.js";

// The free Cloudflare plan allows 50 database queries per Worker call; the timer's call is one (ADR 0085).
const QUERY_BUDGET = 50;
const DAY_MS = 86_400_000;

async function oldTrash({ deps, owner }: TestSite, count: number) {
  for (let i = 0; i < count; i++) {
    const { id } = await createPost(deps, owner, {
      translations: [{ locale: "en", title: "Old", slug: `old-${i}`, body: doc("Old") }],
    });
    await trashPost(deps, owner, id);
  }
}

async function dueContent({ deps, owner, platform }: TestSite, count: number) {
  const publishAt = new Date(Date.parse(platform.clock.now()) + 60_000).toISOString();
  for (let i = 0; i < count; i++) {
    const post = await createPost(deps, owner, {
      translations: [{ locale: "en", title: "Due", slug: `due-${i}`, body: doc("Due") }],
    });
    await transitionPost(deps, owner, post.id, { to: "scheduled", publishAt });
    const page = await createPage(deps, owner, {
      translations: [{ locale: "en", title: "Due", slug: `page-${i}`, blocks: [] }],
    });
    await transitionPage(deps, owner, page.id, { to: "scheduled", publishAt });
  }
}

describe("runJobs: the query budget", () => {
  it("keeps every run under 50 queries with due content, old trash and a failing webhook", async () => {
    const site = await testSite(["en"]);
    const { platform, call, cookie } = site;
    platform.fetch = async () => new Response(null, { status: 500 });
    await call("PUT", "/api/admin/webhook", { cookie, body: { url: "https://receiver.example.com/hook" } });
    await oldTrash(site, TRASH_BATCH + 5);
    await dueContent(site, DUE_PER_RUN + 5);
    platform.clock.advance((TRASH_KEEP_DAYS + 1) * DAY_MS);
    const server = createServer();
    const counts: number[] = [];
    for (let run = 0; run < 20 && (await platform.kv.get(WEEKLY_KEY)) === null; run++) {
      platform.queries.length = 0;
      expect((await server.runJobs(platform)).failed).toEqual([]);
      counts.push(platform.queries.length);
    }
    expect(await platform.kv.get(WEEKLY_KEY)).not.toBeNull();
    expect(Math.max(...counts)).toBeLessThan(QUERY_BUDGET);
    expect((await call("GET", `/en/due-${DUE_PER_RUN + 4}/`)).status).toBe(200);
    // One weekly purge takes one batch; the few left over wait for next week.
    expect(await emptyTrash(site.deps, site.owner, "post")).toEqual({ deleted: 5, more: false });
  });
});
