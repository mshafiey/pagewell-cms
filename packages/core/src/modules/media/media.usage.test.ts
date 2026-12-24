import type { List } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import {
  items,
  lists,
  pages,
  pageTranslations,
  posts,
  postTranslations,
  siteDraft,
} from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { assertMediaExist, newRefs, pageMediaRefs } from "./media.refs.js";
import { deleteMedia, uploadMedia } from "./media.service.js";
import { fileOf, mediaTestDeps, SAMPLES, USER } from "./media.test-utils.js";
import { getMediaUses, isMediaLive } from "./media.usage.js";

let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };
let seq = 0;
const nextId = () => `01J0000000000000000000E${String(++seq).padStart(3, "0")}`;

const upload = (filename: string) =>
  uploadMedia(
    t.deps,
    editor,
    { filename, mimeType: "image/png", size: 2000, width: 1200, height: 800, alt: [] },
    fileOf(SAMPLES.png, 2000),
  );

async function addPost(title: string, coverMediaId: string, status: "draft" | "published" = "draft") {
  const id = nextId();
  const at = t.clock.now();
  await t.deps.db
    .insert(posts)
    .values({ id, authorId: USER, status, coverMediaId, createdAt: at, updatedAt: at });
  const body = { type: "doc" as const, content: [] };
  await t.deps.db.insert(postTranslations).values({ postId: id, locale: "en", title, slug: id, body });
  return id;
}

async function addPage(title: string, mediaId: string, trashedAt: string | null = null) {
  const id = nextId();
  const at = t.clock.now();
  await t.deps.db.insert(pages).values({ id, authorId: USER, createdAt: at, updatedAt: at, trashedAt });
  const blocks = [{ id: nextId(), type: "hero", data: { heading: "Hi", mediaId } }];
  await t.deps.db.insert(pageTranslations).values({ pageId: id, locale: "en", title, slug: id, blocks });
  return id;
}

type Data = Record<string, unknown>;
async function addItem(slug: string, draft: Data, published: Data | null, trashedAt?: string) {
  const at = t.clock.now();
  const by = { createdBy: USER, createdAt: at, updatedBy: USER, updatedAt: at };
  const row = { id: nextId(), type: "shop:product", locale: "en", slug, publishedAt: at, ...by };
  await t.deps.db.insert(items).values({ ...row, draft, published, trashedAt });
}

beforeEach(async () => {
  t = await mediaTestDeps();
});

describe("getMediaUses", () => {
  it("names the posts, pages and lists that use a photo, not the trashed ones", async () => {
    const used = await upload("used.png");
    const free = await upload("free.png");
    const post = await addPost("Cover post", used.id);
    const about = await addPage("About us", used.id);
    await addPage("Old page", used.id, t.clock.now());
    const list = { id: nextId(), name: "Our team" };
    const entry = { id: nextId(), mediaId: used.id, texts: [{ locale: "en", name: "Sam" }] };
    const data = { type: "people", texts: [{ locale: "en", name: list.name }], entries: [entry] } as List;
    await t.deps.db.insert(lists).values({ id: list.id, data, updatedAt: t.clock.now() });

    expect(await getMediaUses(t.deps, editor, [used.id, free.id])).toEqual({
      [used.id]: [
        { kind: "post", id: post, name: "Cover post" },
        { kind: "page", id: about, name: "About us" },
        { kind: "list", id: list.id, name: "Our team" },
      ],
    });
  });

  it("names a plugin item by its address, for a photo of its draft or its live copy, not a trashed one", async () => {
    const [first, second] = [await upload("a.png"), await upload("b.png")];
    await addItem("blue-vase", { photos: [{ mediaId: first.id }] }, { photos: [{ mediaId: second.id }] });
    await addItem("old-vase", { photos: [{ mediaId: first.id }] }, null, t.clock.now());
    expect(await getMediaUses(t.deps, editor, [first.id, second.id])).toEqual({
      [first.id]: [{ kind: "item", id: expect.any(String), name: "blue-vase" }],
      [second.id]: [{ kind: "item", id: expect.any(String), name: "blue-vase" }],
    });
  });

  it("names the uses of many photos at once, the preview too, in six queries", async () => {
    const used = await upload("used.png");
    const free = await upload("free.png");
    const inDraft = await upload("draft.png");
    await addPost("Cover post", used.id);
    const texts = [{ locale: "en", name: "New list" }];
    const data = JSON.stringify({ texts, entries: [{ mediaId: inDraft.id }] });
    await t.deps.db.insert(siteDraft).values({ key: `list:${nextId()}`, data, liveAt: "", rev: "r1" });
    t.queries.length = 0;
    expect(await getMediaUses(t.deps, editor, [used.id, free.id, inDraft.id])).toEqual({
      [used.id]: [{ kind: "post", id: expect.any(String), name: "Cover post" }],
      [inDraft.id]: [{ kind: "site", id: null, name: "New list" }],
    });
    expect(t.queries).toHaveLength(6);
  });
});

describe("isMediaLive", () => {
  it("is true only when published content shows the photo", async () => {
    const photo = await upload("p.png");
    await addPost("Draft", photo.id);
    expect(await isMediaLive(t.deps.db, photo.id)).toBe(false);
    await addPost("Live", photo.id, "published");
    expect(await isMediaLive(t.deps.db, photo.id)).toBe(true);
  });

  it("counts a plugin item only while its live copy shows the photo", async () => {
    const [inDraft, live] = [await upload("a.png"), await upload("b.png")];
    await addItem("blue-vase", { coverMediaId: inDraft.id }, { coverMediaId: live.id });
    expect(await isMediaLive(t.deps.db, inDraft.id)).toBe(false);
    expect(await isMediaLive(t.deps.db, live.id)).toBe(true);
  });
});

describe("assertMediaExist", () => {
  const refsTo = (...ids: string[]) =>
    pageMediaRefs([{ locale: "en", blocks: ids.map((mediaId) => ({ data: { mediaId } })) }]);

  it("lets the AI use library photos and names each missing or deleted one by its path", async () => {
    const kept = await upload("kept.png");
    const gone = await upload("gone.png");
    await deleteMedia(t.deps, editor, gone.id);
    await expect(assertMediaExist(t.deps.db, ai, refsTo(kept.id))).resolves.toBeUndefined();
    await expect(assertMediaExist(t.deps.db, ai, refsTo(kept.id, gone.id))).rejects.toMatchObject({
      code: "validation",
      fields: { "translations.en.blocks.1.data.mediaId": [`No image with id ${gone.id}`] },
    });
  });

  it("does not check a person's save, and refuses too many new photos in one AI save", async () => {
    await expect(
      assertMediaExist(t.deps.db, editor, refsTo("01J00000000000000000000000")),
    ).resolves.toBeUndefined();
    const many = refsTo(...Array.from({ length: 181 }, () => nextId()));
    await expect(assertMediaExist(t.deps.db, ai, many)).rejects.toMatchObject({ code: "validation" });
  });

  it("newRefs keeps only photos the earlier version did not use", () => {
    expect(newRefs(refsTo("a", "b"), refsTo("b")).map((r) => r.id)).toEqual(["a"]);
  });
});
