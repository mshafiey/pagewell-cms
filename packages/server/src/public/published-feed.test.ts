import { createPost, setHomePage, transitionPost, trashPost, updatePost } from "@pagewell/core";
import { media, mediaTranslations } from "@pagewell/core/db";
import { createPluginRegistry, definePlugin, publishItem, saveItemDraft } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { addPage, addPost, doc, type TestSite, testSite } from "./public.test-utils.js";

// The published-items feed (ADR 0062).

type Feed = {
  items: { type: string; id: string; url: string; title: string; summary: string | null; image: unknown }[];
  nextCursor: string | null;
  hasMore: boolean;
  types: string[];
};

const read = async (s: TestSite, query: string) => {
  const res = await s.call("GET", `/api/public/feed?${query}`);
  expect(res.status).toBe(200);
  return (await res.json()) as Feed;
};
const titles = (feed: Feed) => feed.items.map((i) => i.title);

async function addCover(s: TestSite, alt: string) {
  const id = s.deps.ids.newId();
  await s.deps.db.insert(media).values({
    id,
    key: "media/2026/12/cover.webp",
    filename: "cover.webp",
    mimeType: "image/webp",
    size: 10,
    width: 800,
    height: 600,
    uploadedBy: s.owner.type === "user" ? s.owner.userId : "",
    createdAt: s.platform.clock.now(),
  });
  await s.deps.db.insert(mediaTranslations).values({ mediaId: id, locale: "en", alt });
  return id;
}

// A hand-written schema (the server package has no zod).
type Note = { title: string; hidden?: boolean };
const fields = {
  safeParse: (v: unknown) => {
    const { title, hidden } = (v ?? {}) as Partial<Note>;
    return typeof title === "string"
      ? { success: true as const, data: { title, ...(hidden && { hidden }) } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } };
  },
};
const page = (base: string) => ({
  base,
  view: ({ item }: { item: { data: Note } }) => ({ title: item.data.title, data: {} }),
  template: "<h1>{{item.title}}</h1>",
});
const types: Record<string, Parameters<typeof publishItem>[2]> = {};
const plugins = createPluginRegistry([
  definePlugin({
    id: "notes",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Notes", what: "Notes.", adds: "note pages.", icon: "grid" },
    permissions: [
      { permission: "notes:edit", roles: ["owner"] },
      { permission: "notes:publish", roles: ["owner"] },
    ],
    setup(ctx) {
      const common = { fields, edit: "notes:edit", publish: "notes:publish" } as const;
      types.note = ctx.contentTypes.register({
        ...common,
        name: "note",
        label: "Notes",
        page: {
          ...page("notes"),
          feed: (data: Note) => {
            if (data.title === "Throws") throw new Error("A broken feed");
            if (data.title === "Bad") return { title: data.title, image: "not-a-media-id" };
            return data.hidden ? null : { title: data.title, summary: "A note" };
          },
        },
      });
      types.memo = ctx.contentTypes.register({
        ...common,
        name: "memo",
        label: "Memos",
        page: page("memos"),
      });
    },
  }),
]);

async function addNote(s: TestSite, slug: string, data: Note, type = "note") {
  const kind = types[type] as NonNullable<(typeof types)[string]>;
  const made = await saveItemDraft(s.deps, s.owner, kind, { locale: "en", slug, data });
  await publishItem(s.deps, s.owner, kind, made.id);
  return made;
}

describe("public site: published-items feed", () => {
  it("lists published posts only, with addresses and the cover photo; it may be cached a while", async () => {
    const s = await testSite(["en", "fa"]);
    const cover = await addCover(s, "A red kettle");
    const post = await createPost(s.deps, s.owner, {
      coverMediaId: cover,
      translations: [{ locale: "en", title: "Kettle", slug: "kettle", summary: "Care", body: doc("x") }],
    });
    await transitionPost(s.deps, s.owner, post.id, { to: "published" });
    await addPost(s, "en", "draft", { title: "A draft", draft: true });
    const trashed = await addPost(s, "en", "trashed", { title: "Trashed", draft: true });
    await trashPost(s.deps, s.owner, trashed.id);
    const later = await addPost(s, "en", "later", { title: "Scheduled", draft: true });
    const publishAt = new Date(Date.parse(s.platform.clock.now()) + 60_000).toISOString();
    await transitionPost(s.deps, s.owner, later.id, { to: "scheduled", publishAt });
    await addPost(s, "fa", "other", { title: "Other language" });

    const res = await s.call("GET", "/api/public/feed?locale=en&type=post");
    expect(res.headers.get("cache-control")).toBe("public, max-age=60, s-maxage=300");
    const feed = (await res.json()) as Feed;
    expect(feed.items).toEqual([
      expect.objectContaining({
        type: "post",
        id: post.id,
        locale: "en",
        url: "https://admin.example.test/en/kettle/",
        title: "Kettle",
        summary: "Care",
        image: { url: "https://admin.example.test/media/2026/12/cover.webp", alt: "A red kettle" },
      }),
    ]);
    expect(feed).toMatchObject({ hasMore: false, types: ["post", "page"] });
  });

  it("lists live pages, the home page at the language's own address", async () => {
    const s = await testSite(["en"]);
    const home = await addPage(s, "en", "welcome");
    await setHomePage(s.deps, s.owner, home.id);
    await addPage(s, "en", "about");
    const feed = await read(s, "locale=en&type=page");
    expect(feed.items.map((i) => i.url).sort()).toEqual([
      "https://admin.example.test/en/",
      "https://admin.example.test/en/about/",
    ]);
    expect(feed.items[0]).toMatchObject({ type: "page", image: null });
  });

  it("pages through with the cursor, and a changed post comes again at the end", async () => {
    const s = await testSite(["en"]);
    const first = await addPost(s, "en", "one", { title: "One" });
    await addPost(s, "en", "two", { title: "Two" });
    await addPost(s, "en", "three", { title: "Three" });
    const pageOne = await read(s, "locale=en&limit=2");
    expect(titles(pageOne)).toEqual(["One", "Two"]);
    expect(pageOne.hasMore).toBe(true);
    const pageTwo = await read(s, `locale=en&limit=2&cursor=${pageOne.nextCursor}`);
    expect(titles(pageTwo)).toEqual(["Three"]);
    expect(pageTwo.hasMore).toBe(false);

    s.platform.clock.advance(60_000);
    const since = s.platform.clock.now();
    await updatePost(s.deps, s.owner, first.id, {
      translations: [{ locale: "en", title: "One again", slug: "one", body: doc("y") }],
    });
    expect(titles(await read(s, `locale=en&cursor=${pageTwo.nextCursor}`))).toEqual(["One again"]);
    expect(titles(await read(s, `locale=en&since=${since}`))).toEqual(["One again"]);
  });

  it("lists plugin items only of types that opt in, while their plugin is on", async () => {
    const s = await testSite(["en"], { plugins });
    const first = await addNote(s, "first", { title: "First note" });
    await addNote(s, "private", { title: "Left out", hidden: true });
    await addNote(s, "last", { title: "Last note" });
    await addNote(s, "memo", { title: "A memo" }, "memo");
    // A newer draft of a live item and a never-published item stay out of the feed.
    const note = types.note as never;
    await saveItemDraft(s.deps, s.owner, note, {
      id: first.id,
      locale: "en",
      slug: "first",
      data: { title: "Draft words" },
    });
    await saveItemDraft(s.deps, s.owner, note, {
      locale: "en",
      slug: "draft",
      data: { title: "Draft note" },
    });
    expect((await s.call("GET", "/api/public/feed?locale=en&type=notes:note")).status).toBe(404);

    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { notes: "on" } } });
    const feed = await read(s, "locale=en&type=notes:note&limit=2");
    expect(feed.types).toEqual(["post", "page", "notes:note"]);
    expect(feed.items).toEqual([
      expect.objectContaining({
        title: "First note",
        summary: "A note",
        url: "https://admin.example.test/en/notes/first/",
      }),
    ]);
    // The item the plugin leaves out still moves the cursor on.
    expect(titles(await read(s, `locale=en&type=notes:note&cursor=${feed.nextCursor}`))).toEqual([
      "Last note",
    ]);
    expect((await s.call("GET", "/api/public/feed?locale=en&type=notes:memo")).status).toBe(404);
  });

  it("leaves out an item whose feed throws or gives a bad entry, and pages past it", async () => {
    const s = await testSite(["en"], { plugins });
    await s.call("PUT", "/api/admin/settings", { cookie: s.cookie, body: { plugins: { notes: "on" } } });
    await addNote(s, "first", { title: "First note" });
    await addNote(s, "throws", { title: "Throws" });
    await addNote(s, "bad", { title: "Bad" });
    await addNote(s, "last", { title: "Last note" });
    const feed = await read(s, "locale=en&type=notes:note&limit=3");
    expect(titles(feed)).toEqual(["First note"]);
    expect(feed.hasMore).toBe(true);
    const next = await read(s, `locale=en&type=notes:note&cursor=${feed.nextCursor}`);
    expect(titles(next)).toEqual(["Last note"]);
  });

  it("refuses a bad query, an unknown type and a language the site does not use", async () => {
    const s = await testSite(["en"]);
    const both = "since=2026-01-01T00:00:00Z&cursor=2026-01-01T00:00:00.000Z|01ARZ3NDEKTSV4RRFFQ69G5FAV";
    expect((await s.call("GET", `/api/public/feed?locale=en&${both}`)).status).toBe(400);
    expect((await s.call("GET", "/api/public/feed?locale=en&limit=51")).status).toBe(400);
    expect((await s.call("GET", "/api/public/feed?locale=en&type=Post")).status).toBe(400);
    expect((await s.call("GET", "/api/public/feed?locale=en&type=shop:item")).status).toBe(404);
    expect((await s.call("GET", "/api/public/feed?locale=fa")).status).toBe(404);
    expect((await s.call("POST", "/api/public/feed?locale=en")).status).toBe(405);
  });

  it("reads three queries at most for a full page with photos", async () => {
    const s = await testSite(["en"]);
    const cover = await addCover(s, "A photo");
    for (const slug of ["a", "b", "c"]) {
      const post = await createPost(s.deps, s.owner, {
        coverMediaId: cover,
        translations: [{ locale: "en", title: slug, slug, body: doc("x") }],
      });
      await transitionPost(s.deps, s.owner, post.id, { to: "published" });
    }
    s.platform.queries.length = 0;
    expect((await read(s, "locale=en")).items).toHaveLength(3);
    expect(s.platform.queries.length).toBeLessThanOrEqual(3);
  });
});
