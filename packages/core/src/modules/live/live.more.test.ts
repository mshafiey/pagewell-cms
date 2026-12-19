import { beforeAll, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps } from "../content.test-utils.js";
import { createPost, transitionPost } from "../posts/posts.service.js";
import { createRedirect } from "../redirects/redirects.service.js";
import { createCategory } from "../taxonomy/taxonomy.service.js";
import { listLiveCardsPerCategory } from "./live.cards.js";
import { listPublicPosts, lookupRedirect } from "./public-posts.js";

let t: TestDeps;
const editor = () => as("editor");
const doc = { type: "doc" as const, content: [] };
const cats: Record<string, string> = {};

async function post(cat: string, slug: string, opts: { live?: boolean; en?: boolean } = {}) {
  t.clock.advance(1000);
  const translations = [{ locale: "fa" as const, title: slug, slug, body: doc }];
  if (opts.en !== false)
    translations.push({ locale: "en" as never, title: slug, slug: `en-${slug}`, body: doc });
  const made = await createPost(t.deps, editor(), { categoryId: cats[cat], translations });
  if (opts.live !== false) await transitionPost(t.deps, editor(), made.id, { to: "published" });
}

beforeAll(async () => {
  t = await contentTestDeps();
  for (const name of ["first", "second", "third", "empty"]) {
    const made = await createCategory(t.deps, editor(), {
      translations: [{ locale: "fa", name, slug: name }],
    });
    cats[name] = made.id;
  }
  // first: 4 live (the newest has no English), second: 2 live and a draft, third: 1 live.
  for (const n of [1, 2, 3]) await post("first", `first-${n}`);
  await post("second", "second-1");
  await post("third", "third-1");
  await post("second", "second-2");
  await post("second", "second-draft", { live: false });
  await post("first", "first-4", { en: false });
});

describe("listLiveCardsPerCategory", () => {
  const slugs = (rows: { slug: string; categoryId: string | null }[], cat: string) =>
    rows.filter((r) => r.categoryId === cats[cat]).map((r) => r.slug);

  it("gives the newest live posts of each asked category in one query", async () => {
    t.queries.length = 0;
    const rows = await listLiveCardsPerCategory(
      t.deps,
      "fa",
      [cats.first, cats.second, cats.empty] as string[],
      2,
    );
    expect(t.queries).toHaveLength(1);
    expect(slugs(rows, "first")).toEqual(["first-4", "first-3"]);
    expect(slugs(rows, "second")).toEqual(["second-2", "second-1"]);
    expect(rows).toHaveLength(4);
  });

  it("a post without the page's language takes no place, and no category asks nothing", async () => {
    const rows = await listLiveCardsPerCategory(t.deps, "en", [cats.first as string], 2);
    expect(rows.map((r) => r.slug)).toEqual(["en-first-3", "en-first-2"]);
    t.queries.length = 0;
    expect(await listLiveCardsPerCategory(t.deps, "fa", [], 3)).toEqual([]);
    expect(t.queries).toHaveLength(0);
  });
});

describe("listPublicPosts", () => {
  it("pages through live posts with a cursor, never a draft", async () => {
    const first = await listPublicPosts(t.deps, { locale: "fa", limit: 4 });
    expect(first.items.map((p) => p.slug)).toEqual(["first-4", "second-2", "third-1", "second-1"]);
    expect(first.items[0]).not.toHaveProperty("id");
    const rest = await listPublicPosts(t.deps, { locale: "fa", limit: 4, cursor: first.nextCursor ?? "" });
    expect(rest.items.map((p) => p.slug)).toEqual(["first-3", "first-2", "first-1"]);
    expect(rest.nextCursor).toBeNull();
  });
});

describe("lookupRedirect", () => {
  it("finds a stored redirect by exact path, else null", async () => {
    await createRedirect(t.deps, as("owner"), { from: "/old", to: "/new", status: 301 });
    expect(await lookupRedirect(t.deps, "/old")).toEqual({ to: "/new", status: 301 });
    expect(await lookupRedirect(t.deps, "/old/")).toBeNull();
  });
});
