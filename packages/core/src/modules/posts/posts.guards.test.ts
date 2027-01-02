import type { CreatePostInput, Role } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { pages, pageTranslations } from "../../db/schema/index.js";
import { aiDraftsOnly } from "../../permissions/permissions.js";
import type { TestDeps } from "../../testing/index.js";
import { contentTestDeps, OTHER, USER } from "../content.test-utils.js";
import { updateWorkflow as movePage } from "../pages/pages.repo.js";
import { createPage } from "../pages/pages.service.js";
import { updateWorkflow as movePost } from "./posts.repo.js";
import {
  createPost,
  listPostRevisions,
  listPosts,
  restorePostRevision,
  transitionPost,
  trashPost,
  updatePost,
} from "./posts.service.js";

let t: TestDeps;
const T0 = "2026-01-01T00:00:00.000Z";
const as = (userId: string, role: Role): Actor => ({ type: "user", userId, role });
const editor = () => as(USER, "editor");
const author = () => as(OTHER, "author");
const ai = (): Actor => ({ type: "ai", userId: USER, role: "owner", clientId: "c" });

const input = (slug: string, title: string): CreatePostInput => ({
  translations: [
    {
      locale: "en",
      title,
      slug,
      body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: title }] }] },
    },
  ],
});
const query = (q: string) => ({ limit: 20, trashed: "false" as const, ai: "false" as const, q });

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("live content is protected", () => {
  it("neither the AI nor an author can edit or restore into a published post", async () => {
    const mine = await createPost(t.deps, author(), input("live-a", "Live"));
    await updatePost(t.deps, author(), mine.id, { tagIds: [] }); // draft: allowed, makes a revision
    await transitionPost(t.deps, editor(), mine.id, { to: "published" });
    const [rev] = await listPostRevisions(t.deps, author(), mine.id);

    await expect(updatePost(t.deps, ai(), mine.id, { tagIds: [] })).rejects.toMatchObject({
      code: "forbidden",
      message: aiDraftsOnly({ kind: "post", status: "published" }),
    });
    for (const actor of [ai(), author()]) {
      await expect(updatePost(t.deps, actor, mine.id, { tagIds: [] })).rejects.toMatchObject({
        code: "forbidden",
      });
      await expect(restorePostRevision(t.deps, actor, mine.id, rev?.id as string)).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    await expect(updatePost(t.deps, editor(), mine.id, { tagIds: [] })).resolves.toBeTruthy();
  });

  it("the AI can mark a draft as featured, never a live post", async () => {
    const post = await createPost(t.deps, ai(), { ...input("star", "Star"), featured: true });
    expect(post.featured).toBe(true);
    await transitionPost(t.deps, editor(), post.id, { to: "published" });
    await expect(updatePost(t.deps, ai(), post.id, { featured: false })).rejects.toMatchObject({
      code: "forbidden",
    });
    expect((await updatePost(t.deps, editor(), post.id, { featured: false })).featured).toBe(false);
  });

  it("an update that does not name the featured mark keeps it", async () => {
    const post = await createPost(t.deps, editor(), { ...input("keep", "Keep"), featured: true });
    await updatePost(t.deps, editor(), post.id, { tagIds: [] });
    const { items } = await listPosts(t.deps, editor(), query("Keep"));
    expect(items[0]?.featured).toBe(true);
  });

  it("the AI can edit drafts but cannot publish", async () => {
    const post = await createPost(t.deps, ai(), input("live-b", "Draft"));
    await expect(updatePost(t.deps, ai(), post.id, { tagIds: [] })).resolves.toBeTruthy();
    await expect(transitionPost(t.deps, ai(), post.id, { to: "published" })).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("trashing a post that was published meanwhile fails", async () => {
    const post = await createPost(t.deps, editor(), input("live-c", "Race"));
    await transitionPost(t.deps, editor(), post.id, { to: "published" });
    await expect(trashPost(t.deps, editor(), post.id)).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("baseRevision", () => {
  it("same revision saves, an older one is refused, none works as before", async () => {
    const post = await createPost(t.deps, ai(), input("rev-a", "Draft"));
    t.clock.advance(1000);
    const saved = await updatePost(t.deps, ai(), post.id, { tagIds: [] }, post.updatedAt);
    t.clock.advance(1000);
    await updatePost(t.deps, editor(), post.id, { tagIds: [] }); // a person edits in the admin
    await expect(updatePost(t.deps, ai(), post.id, { tagIds: [] }, saved.updatedAt)).rejects.toMatchObject({
      code: "conflict",
      message: "The post changed. Read it again, then make your change.",
    });
    await expect(updatePost(t.deps, ai(), post.id, { tagIds: [] })).resolves.toBeTruthy();
  });

  it("an older version never replaces a save the person did not see", async () => {
    const opened = await createPost(t.deps, editor(), input("rev-old", "First"));
    t.clock.advance(1000);
    const seen = await updatePost(t.deps, editor(), opened.id, input("rev-old", "Second"));
    t.clock.advance(1000);
    const newer = await updatePost(t.deps, ai(), opened.id, input("rev-old", "Theirs"));
    const first = (await listPostRevisions(t.deps, editor(), opened.id)).at(-1)?.id as string;
    await expect(
      restorePostRevision(t.deps, editor(), opened.id, first, seen.updatedAt),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await listPostRevisions(t.deps, editor(), opened.id)).toHaveLength(2);
    const back = await restorePostRevision(t.deps, editor(), opened.id, first, newer.updatedAt);
    expect(back.translations[0]?.title).toBe("First");
  });

  it("a post published while the AI saves gets nothing written (guarded batch)", async () => {
    const post = await createPost(t.deps, editor(), input("rev-race", "Draft"));
    t.clock.advance(1000);
    const off = t.deps.hooks.on("content:beforeSave", async () => {
      off();
      await transitionPost(t.deps, editor(), post.id, { to: "published" });
    });
    await expect(updatePost(t.deps, ai(), post.id, { tagIds: [] })).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("rights are checked first: a stale revision on a published post is still 'drafts only'", async () => {
    const post = await createPost(t.deps, editor(), input("rev-b", "Live"));
    await transitionPost(t.deps, editor(), post.id, { to: "published" });
    await expect(updatePost(t.deps, ai(), post.id, { tagIds: [] }, T0)).rejects.toMatchObject({
      code: "forbidden",
      message: aiDraftsOnly({ kind: "post", status: "published" }),
    });
  });
});

describe("missing references", () => {
  it("names the field and id that does not exist", async () => {
    const tag = "01J000000000000000000000T9";
    const cover = "01J000000000000000000000M9";
    const bad = { ...input("ref-a", "Refs"), tagIds: [tag], coverMediaId: cover };
    await expect(createPost(t.deps, editor(), bad)).rejects.toMatchObject({
      code: "validation",
      message: `No tag with id ${tag}; No image with id ${cover}`,
      fields: { tagIds: [`No tag with id ${tag}`], coverMediaId: [`No image with id ${cover}`] },
    });
  });
});

describe("search wildcards", () => {
  it("treats % and _ as plain characters", async () => {
    await createPost(t.deps, editor(), input("w-1", "Sale 50% off"));
    await createPost(t.deps, editor(), input("w-2", "Sale 50x off"));
    await createPost(t.deps, editor(), input("w-3", "a_b"));
    await createPost(t.deps, editor(), input("w-4", "axb"));
    const percent = await listPosts(t.deps, editor(), query("50%"));
    expect(percent.items.map((p) => p.translations[0]?.title)).toEqual(["Sale 50% off"]);
    const underscore = await listPosts(t.deps, editor(), query("a_b"));
    expect(underscore.items.map((p) => p.translations[0]?.title)).toEqual(["a_b"]);
  });
});

describe("shared URL space with pages", () => {
  it("refuses a slug a page already uses in that language", async () => {
    const page = "01J000000000000000000000P1";
    await t.deps.db.insert(pages).values({ id: page, authorId: USER, createdAt: T0, updatedAt: T0 });
    await t.deps.db
      .insert(pageTranslations)
      .values({ pageId: page, locale: "en", title: "About", slug: "about", blocks: [] });
    await expect(createPost(t.deps, editor(), input("about", "Mine"))).rejects.toMatchObject({
      code: "conflict",
    });
  });
});

describe("a state change", () => {
  const next = {
    status: "published" as const,
    publishAt: null,
    publishedAt: T0,
    updatedAt: "2026-01-02T00:00:00.000Z",
    reviewNote: null,
  };

  it("does not publish a post whose words were saved after the service read it", async () => {
    const seen = await createPost(t.deps, editor(), input("late-words", "Old"));
    t.clock.advance(1000);
    await updatePost(t.deps, editor(), seen.id, input("late-words", "New"));
    expect(await movePost(t.deps.db, seen, next)).toBe(false);
  });

  it("does not publish a page whose words were saved after the service read it", async () => {
    const translations = [{ locale: "en" as const, title: "Old", slug: "late-page", blocks: [] }];
    const seen = await createPage(t.deps, editor(), { translations });
    await t.deps.db.update(pages).set({ updatedAt: "2026-01-01T12:00:00.000Z" }).where(eq(pages.id, seen.id));
    expect(await movePage(t.deps.db, seen, next)).toBe(false);
  });
});
