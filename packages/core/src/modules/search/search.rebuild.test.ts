import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { createPage, transitionPage } from "../pages/pages.service.js";
import { createPost, transitionPost } from "../posts/posts.service.js";
import { registerSearchIndex } from "./search.index.js";
import { INDEX_VERSION, REBUILD_PER_RUN, rebuildSearchIndex } from "./search.rebuild.js";
import { readIndexState } from "./search.repo.js";
import { searchContent } from "./search.service.js";

let t: TestDeps;
const owner = () => as("owner");
const snippet = async (q: string) => (await searchContent(t.deps, { q })).items[0]?.snippet;
const POSTS = REBUILD_PER_RUN + 1;

/** Runs the job step until it has nothing left; returns the count of each run. */
async function runAll(): Promise<number[]> {
  const counts: number[] = [];
  for (let i = 0; i < 10; i++) {
    counts.push(await rebuildSearchIndex(t.deps));
    if ((await readIndexState(t.deps.db))?.done === INDEX_VERSION) break;
  }
  return counts;
}

beforeAll(async () => {
  t = await contentTestDeps();
  registerSearchIndex(t.deps);
  const blocks = [{ id: t.deps.ids.newId(), type: "hero", data: { heading: "Zebra readers" } }];
  const page = await createPage(t.deps, owner(), {
    translations: [{ locale: "en", title: "About", slug: "about-old", blocks }],
  });
  await transitionPage(t.deps, owner(), page.id, { to: "published" });
  for (let i = 0; i < POSTS; i++) {
    const post = await createPost(t.deps, owner(), {
      translations: [
        { locale: "en", title: `Old post ${i}`, slug: `old-${i}`, body: { type: "doc", content: [] } },
      ],
    });
    await transitionPost(t.deps, owner(), post.id, { to: "published" });
  }
  // Rows as older index rules wrote them: the body ends with a block option value.
  await t.deps.db.run(sql`UPDATE search_index SET body = body || ' end'`);
});

describe("search index rebuild", () => {
  it("builds old rows again over several runs, then does no work", async () => {
    expect(await snippet("zebra")).toMatch(/ end$/);
    const counts = await runAll();
    // Posts first (one full run, then the rest), then the page.
    expect(counts).toEqual([REBUILD_PER_RUN, POSTS - REBUILD_PER_RUN, 1]);
    expect(await snippet("zebra")).toBe("<mark>Zebra</mark> readers");
    expect((await searchContent(t.deps, { q: "end" })).items).toHaveLength(0);
    t.queries.length = 0;
    expect(await rebuildSearchIndex(t.deps)).toBe(0);
    expect(t.queries).toHaveLength(1);
  });

  it("a site with nothing live is done after two runs", async () => {
    await t.deps.db.run(sql`DELETE FROM settings WHERE key = 'searchIndex'`);
    await t.deps.db.run(sql`UPDATE posts SET status = 'draft'`);
    await t.deps.db.run(sql`UPDATE pages SET status = 'draft'`);
    expect(await runAll()).toEqual([0, 0]);
    expect(await readIndexState(t.deps.db)).toEqual({ done: INDEX_VERSION });
  });
});
