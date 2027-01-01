import type { Media } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps, USER } from "../content.test-utils.js";
import { insertMedia } from "../media/media.repo.js";
import { createPage, setHomePage, transitionPage } from "../pages/pages.service.js";
import { createPost, transitionPost, trashPost, updatePost } from "../posts/posts.service.js";
import { createCategory, createTag } from "../taxonomy/taxonomy.service.js";
import { countLiveCards, listCategoryTags, listLiveCards, listLiveNeighbours } from "./live.cards.js";
import { findLiveHomePage, findLivePage, findLivePost, listLiveSlugs, listLiveTags } from "./live.items.js";
import {
  listContentSlugs,
  listLiveAddresses,
  listLiveMedia,
  listLivePages,
  listTagNames,
} from "./live.site.js";
import { loadMedia } from "./site-view.js";

let t: TestDeps;
const editor = () => as("editor");
const doc = { type: "doc" as const, content: [{ type: "paragraph" as const }] };
let categoryId = "";
let tagId = "";
const ids: Record<string, string> = {};

async function post(slug: string, to?: "published" | "trash") {
  t.clock.advance(1000);
  const made = await createPost(t.deps, editor(), {
    categoryId,
    tagIds: [tagId],
    translations: [
      { locale: "fa", title: `نوشته ${slug}`, slug, body: doc },
      { locale: "en", title: `Post ${slug}`, slug: `en-${slug}`, body: doc },
    ],
  });
  if (to) await transitionPost(t.deps, editor(), made.id, { to: "published" });
  if (to === "trash") {
    await transitionPost(t.deps, editor(), made.id, { to: "draft" });
    await trashPost(t.deps, editor(), made.id);
  }
  ids[slug] = made.id;
}

async function page(slug: string, live: boolean) {
  const made = await createPage(t.deps, editor(), {
    translations: [{ locale: "en", title: slug, slug, blocks: [] }],
  });
  if (live) await transitionPage(t.deps, editor(), made.id, { to: "published" });
  ids[slug] = made.id;
}

beforeAll(async () => {
  t = await contentTestDeps();
  const cat = await createCategory(t.deps, editor(), {
    translations: [{ locale: "fa", name: "دسته", slug: "cat" }],
  });
  categoryId = cat.id;
  const tag = await createTag(t.deps, editor(), {
    translations: [
      { locale: "fa", name: "راه", slug: "rah" },
      { locale: "en", name: "Roads", slug: "roads" },
    ],
  });
  tagId = tag.id;
  await post("old", "published");
  await post("new", "published");
  await post("draft");
  await post("gone", "trash");
  await page("about", true);
  await page("hidden", false);
});

describe("live posts", () => {
  it("lists live posts newest first; drafts and trashed posts never show", async () => {
    expect((await listLiveCards(t.deps, "fa", { limit: 10 })).map((r) => r.slug)).toEqual(["new", "old"]);
    expect(await countLiveCards(t.deps, "fa", { categoryId })).toBe(2);
  });

  it("filters by category and tag and pages with an offset", async () => {
    const rows = await listLiveCards(t.deps, "fa", { categoryId, limit: 1, offset: 1 });
    expect(rows.map((r) => r.slug)).toEqual(["old"]);
    expect((await listLiveCards(t.deps, "en", { tagSlug: "roads", limit: 10 })).map((r) => r.slug)).toEqual([
      "en-new",
      "en-old",
    ]);
    expect(await countLiveCards(t.deps, "fa", { categoryId, tagSlug: "none" })).toBe(0);
    expect(await listCategoryTags(t.deps, "en", categoryId)).toEqual([{ name: "Roads", slug: "roads" }]);
  });

  it("finds the older and newer live post, never a draft", async () => {
    const [newest, oldest] = await listLiveCards(t.deps, "fa", { limit: 10 });
    if (!newest || !oldest) throw new Error("seed");
    const fromNew = await listLiveNeighbours(t.deps, "fa", newest.publishedAt);
    expect(fromNew.older?.slug).toBe("old");
    expect(fromNew.newer).toBeUndefined();
    expect((await listLiveNeighbours(t.deps, "fa", oldest.publishedAt)).newer?.slug).toBe("new");
  });

  it("finds a live post by slug with the writer's name, never a draft or another language's slug", async () => {
    expect(await findLivePost(t.deps, "fa", "new")).toMatchObject({ title: "نوشته new", authorName: "One" });
    expect(await findLivePost(t.deps, "fa", "draft")).toBeUndefined();
    expect(await findLivePost(t.deps, "fa", "gone")).toBeUndefined();
    expect(await findLivePost(t.deps, "en", "new")).toBeUndefined();
  });

  it("gives tags and slugs of live posts only", async () => {
    expect((await listLiveTags(t.deps, "fa", ids.new ?? "")).map((x) => x.name)).toEqual(["راه"]);
    expect(await listLiveTags(t.deps, "fa", ids.draft ?? "")).toEqual([]);
    expect(await listLiveSlugs(t.deps, "post", ids.new ?? "")).toEqual(
      expect.arrayContaining([
        { locale: "fa", slug: "new" },
        { locale: "en", slug: "en-new" },
      ]),
    );
    expect(await listLiveSlugs(t.deps, "post", ids.draft ?? "")).toEqual([]);
    expect((await listTagNames(t.deps, "en")).map((x) => x.slug)).toEqual(["roads"]);
  });
});

describe("live pages and site", () => {
  it("finds a live page, never an unpublished one", async () => {
    expect((await findLivePage(t.deps, "en", "about"))?.title).toBe("about");
    expect(await findLivePage(t.deps, "en", "hidden")).toBeUndefined();
    expect(await listLiveSlugs(t.deps, "page", ids.hidden ?? "")).toEqual([]);
  });

  it("lists live pages with the home page first", async () => {
    await setHomePage(t.deps, editor(), ids.about ?? "");
    expect((await listLivePages(t.deps, "en")).map((p) => [p.slug, p.isHome])).toEqual([["about", true]]);
    expect((await findLiveHomePage(t.deps)).map((p) => p.locale)).toEqual(["en"]);
  });

  it("resolves menu links to live content only", async () => {
    const rows = await listContentSlugs(t.deps, "en", {
      posts: [ids.new ?? "", ids.draft ?? ""],
      pages: [ids.about ?? "", ids.hidden ?? ""],
    });
    expect(rows.map((r) => r.slug).sort()).toEqual(["about", "en-new"]);
  });

  it("lists live addresses for the sitemap, pages first, without the home page, within the limit", async () => {
    await page("team", true);
    await setHomePage(t.deps, editor(), ids.about ?? "");
    const slugs = (await listLiveAddresses(t.deps, "en", 100)).map((a) => a.slug);
    expect(slugs).toEqual(["team", "en-new", "en-old"]);
    expect((await listLiveAddresses(t.deps, "en", 2)).map((a) => a.slug)).toEqual(["team", "en-new"]);
  });
});

describe("live photos", () => {
  const photo = (id: string, alt: Media["alt"]): Media => ({
    id,
    key: `media/2026/01/${id.toLowerCase()}.png`,
    filename: "a.png",
    mimeType: "image/png",
    size: 10,
    width: 4,
    height: 3,
    variants: [],
    alt,
    uploadedBy: USER,
    createdAt: t.clock.now(),
  });

  it("gives the asked language's alt text, else another language's, in one query", async () => {
    const [both, one, none] = [
      "01JC0000000000000000000P01",
      "01JC0000000000000000000P02",
      "01JC0000000000000000000P03",
    ];
    await insertMedia(
      t.deps.db,
      photo(both, [
        { locale: "en", alt: "A box" },
        { locale: "fa", alt: "جعبه" },
      ]),
    );
    await insertMedia(t.deps.db, photo(one, [{ locale: "fa", alt: "گل" }]));
    await insertMedia(t.deps.db, photo(none, []));
    t.queries.length = 0;
    const rows = await listLiveMedia(t.deps, "en", [both, one, none]);
    expect(t.queries).toHaveLength(1);
    expect(Object.fromEntries(rows.map((r) => [r.id, r.alt]))).toEqual({
      [both]: "A box",
      [one]: "گل",
      [none]: null,
    });
    expect(rows[0]).not.toHaveProperty("locale");
  });

  it("finds photos by their id, never by reading every photo that is not deleted", async () => {
    const id = "01JC0000000000000000000P09";
    t.queries.length = 0;
    await listLiveMedia(t.deps, "en", [id]);
    const plan = await t.deps.db.all<{ detail: string }>(
      sql`EXPLAIN QUERY PLAN ${sql.raw((t.queries[0] ?? "").replace("?", `'["${id}"]'`))}`,
    );
    const steps = plan.map((step) => step.detail).join("\n");
    expect(steps).toMatch(/SEARCH media USING INDEX \S+ \(id=\?\)/);
    expect(steps).not.toContain("deleted_at");
  });

  it("gives a post's cover its alt text by the same rule, on the card and the post", async () => {
    const [both, one] = ["01JC0000000000000000000P06", "01JC0000000000000000000P07"];
    const alt = [
      { locale: "en" as const, alt: "A bridge" },
      { locale: "fa" as const, alt: "پل" },
    ];
    await insertMedia(t.deps.db, photo(both, alt));
    await insertMedia(t.deps.db, photo(one, alt.slice(1)));
    const coverAlts = async (coverMediaId: string | null) => {
      await updatePost(t.deps, editor(), ids.new ?? "", { coverMediaId });
      return Promise.all(
        (["en", "fa"] as const).map(async (locale) => {
          const [card] = await listLiveCards(t.deps, locale, { limit: 1 });
          const post = await findLivePost(t.deps, locale, card?.slug ?? "");
          return [card?.coverAlt, post?.coverAlt];
        }),
      );
    };
    expect(await coverAlts(both)).toEqual([
      ["A bridge", "A bridge"],
      ["پل", "پل"],
    ]);
    expect(await coverAlts(one)).toEqual([
      ["پل", "پل"],
      ["پل", "پل"],
    ]);
    expect(await coverAlts(null)).toEqual([
      [null, null],
      [null, null],
    ]);
  });

  it("gives a photo with stored copies a srcset and an old photo only its address", async () => {
    const [sized, old] = ["01JC0000000000000000000P04", "01JC0000000000000000000P05"];
    await insertMedia(t.deps.db, { ...photo(sized, []), width: 1600, height: 900, variants: [480, 960] });
    await insertMedia(t.deps.db, photo(old, []));
    const media = await loadMedia(t.deps, "en", [sized, old]);
    const base = `/media/2026/01/${sized.toLowerCase()}`;
    expect(media[sized]?.srcset).toBe(`${base}-480.png 480w, ${base}-960.png 960w, ${base}.png 1600w`);
    expect(media[old]).toEqual({ url: `/media/2026/01/${old.toLowerCase()}.png`, width: 4, height: 3 });
    expect(media[sized]?.share).toBeUndefined();
  });

  it("gives a photo with a 1600 px copy that copy to share", async () => {
    const id = "01JC0000000000000000000P16";
    await insertMedia(t.deps.db, { ...photo(id, []), width: 4000, height: 3000, variants: [480, 1600] });
    const media = await loadMedia(t.deps, "en", [id]);
    expect(media[id]?.share).toBe(`/media/2026/01/${id.toLowerCase()}-1600.png`);
  });
});
