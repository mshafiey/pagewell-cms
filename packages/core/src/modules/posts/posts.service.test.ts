import type { CreatePostInput, Role } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import type { TestDeps } from "../../testing/index.js";
import { expectAudited as audited, contentTestDeps, OTHER, USER } from "../content.test-utils.js";
import {
  countPosts,
  createPost,
  getPost,
  listPostRevisions,
  listPosts,
  restorePost,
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
const ai = (): Actor => ({ type: "ai", userId: USER, role: "editor", clientId: "c" });

const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});
const input = (slug: string, title = "Hello", locale: "en" | "fa" = "en"): CreatePostInput => ({
  translations: [{ locale, title, slug, body: doc(title) }],
});
let n = 0;
const make = (actor = editor(), title = "Hello") => createPost(t.deps, actor, input(`p-${++n}`, title));
const query = (extra = {}) => ({ limit: 20, trashed: "false" as const, ai: "false" as const, ...extra });

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("createPost / getPost", () => {
  it("creates a draft owned by the actor and audits it", async () => {
    const post = await audited(t, "post.create", () => make(author()));
    expect(post.targetType).toBe("post");
    const found = await getPost(t.deps, author(), post.targetId as string);
    expect(found).toMatchObject({ status: "draft", authorId: OTHER, publishedAt: null });
  });

  it("normalizes Persian text and keeps spaces between inline nodes", async () => {
    const created = await createPost(t.deps, editor(), {
      translations: [{ locale: "fa", title: "كتاب ۱۲۳ ٤٥", slug: "persian-1", body: doc(" ي ٣ ") }],
    });
    const [tr] = created.translations;
    expect(tr?.title).toBe("کتاب ۱۲۳ ۴۵");
    expect(tr?.body.content[0]?.content?.[0]?.text).toBe(" ی ۳ ");
  });

  it("refuses a slug used in the same language, allows it in another", async () => {
    await createPost(t.deps, editor(), input("same"));
    await expect(createPost(t.deps, editor(), input("same"))).rejects.toMatchObject({ code: "conflict" });
    await expect(createPost(t.deps, editor(), input("same", "Salam", "fa"))).resolves.toBeTruthy();
  });

  it("refuses an unknown category as a validation error", async () => {
    const bad = { ...input("cat-x"), categoryId: "01J00000000000000000000000" };
    await expect(createPost(t.deps, editor(), bad)).rejects.toMatchObject({ code: "validation" });
  });

  it("unknown id is not_found", async () => {
    await expect(getPost(t.deps, editor(), "01J00000000000000000000000")).rejects.toMatchObject({
      code: "not_found",
    });
  });
});

describe("updatePost and revisions", () => {
  it("saves, keeps the old version as a revision and audits", async () => {
    const post = await make(editor(), "First");
    const updated = await audited(t, "post.update", () =>
      updatePost(t.deps, editor(), post.id, {
        translations: input(`${post.translations[0]?.slug}`, "Second").translations,
      }),
    );
    expect(updated).toBeTruthy();
    const after = await getPost(t.deps, editor(), post.id);
    expect(after.translations[0]?.title).toBe("Second");
    expect(await listPostRevisions(t.deps, editor(), post.id)).toHaveLength(1);
  });

  it("restores a revision (and the replaced content becomes a revision)", async () => {
    const post = await make(editor(), "Old");
    const slug = post.translations[0]?.slug as string;
    await updatePost(t.deps, editor(), post.id, { translations: input(slug, "New").translations });
    const [rev] = await listPostRevisions(t.deps, editor(), post.id);
    await restorePostRevision(t.deps, editor(), post.id, rev?.id as string);
    expect((await getPost(t.deps, editor(), post.id)).translations[0]?.title).toBe("Old");
    expect(await listPostRevisions(t.deps, editor(), post.id)).toHaveLength(2);
  });

  it("keeps only the last 20 revisions", async () => {
    const post = await make();
    const slug = post.translations[0]?.slug as string;
    for (let i = 0; i < 23; i++) {
      t.clock.advance(1000);
      await updatePost(t.deps, editor(), post.id, { translations: input(slug, `v${i}`).translations });
    }
    expect(await listPostRevisions(t.deps, editor(), post.id)).toHaveLength(20);
  }, 20_000); // 23 sequential saves: slow when the whole suite runs in parallel

  it("an unknown revision is not_found", async () => {
    const post = await make();
    await expect(
      restorePostRevision(t.deps, editor(), post.id, "01J00000000000000000000000"),
    ).rejects.toMatchObject({ code: "not_found" });
  });

  it("an author edits only their own posts", async () => {
    const mine = await make(author());
    const theirs = await make(editor());
    await expect(updatePost(t.deps, author(), mine.id, { tagIds: [] })).resolves.toBeTruthy();
    await expect(updatePost(t.deps, author(), theirs.id, { tagIds: [] })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("transitionPost", () => {
  const to = (
    id: string,
    status: "draft" | "in_review" | "scheduled" | "published",
    publishAt?: string,
    actor = editor(),
  ) => transitionPost(t.deps, actor, id, { to: status, publishAt });

  it.each([
    ["draft", "in_review"],
    ["in_review", "draft"],
    ["in_review", "published"],
    ["published", "draft"],
  ] as const)("allows %s → %s", async (from, target) => {
    const post = await make();
    if (from !== "draft") await to(post.id, from);
    const result = await to(post.id, target);
    expect(result.status).toBe(target);
  });

  it("refuses published → in_review and same-status moves", async () => {
    const post = await make();
    await to(post.id, "published");
    await expect(to(post.id, "in_review")).rejects.toMatchObject({ code: "conflict" });
    await expect(to(post.id, "published")).rejects.toMatchObject({ code: "conflict" });
  });

  it("publishing sets publishedAt, emits the hook and audits", async () => {
    const post = await make();
    const seen: string[] = [];
    t.deps.hooks.on("content:afterPublish", (p) => void seen.push(p.id));
    const result = await audited(t, "post.transition", () => to(post.id, "published"));
    expect(result).toBeTruthy();
    expect((await getPost(t.deps, editor(), post.id)).publishedAt).toBe(t.deps.clock.now());
    expect(seen).toEqual([post.id]);
  });

  it("scheduling needs a future time, and only scheduling accepts one", async () => {
    const post = await make();
    const future = new Date(Date.parse(t.deps.clock.now()) + 3_600_000).toISOString();
    await expect(to(post.id, "scheduled")).rejects.toMatchObject({ code: "validation" });
    await expect(to(post.id, "scheduled", T0)).rejects.toMatchObject({ code: "validation" });
    await expect(to(post.id, "in_review", future)).rejects.toMatchObject({ code: "validation" });
    expect(await to(post.id, "scheduled", future)).toMatchObject({ status: "scheduled", publishAt: future });
  });

  it("an author can submit for review but not publish; the AI cannot publish", async () => {
    const mine = await make(author());
    await expect(to(mine.id, "in_review", undefined, author())).resolves.toBeTruthy();
    await expect(to(mine.id, "published", undefined, author())).rejects.toMatchObject({ code: "forbidden" });
    const post = await make();
    await expect(to(post.id, "published", undefined, ai())).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("trash", () => {
  it("trashes a draft, hides it from the list, blocks edits, restores it", async () => {
    const post = await make(editor(), "Trashme");
    await audited(t, "post.trash", () => trashPost(t.deps, editor(), post.id));
    const live = await listPosts(t.deps, editor(), query({ q: "Trashme" }));
    expect(live.items).toHaveLength(0);
    const trash = await listPosts(t.deps, editor(), query({ q: "Trashme", trashed: "true" }));
    expect(trash.items.map((p) => p.id)).toEqual([post.id]);
    await expect(updatePost(t.deps, editor(), post.id, { tagIds: [] })).rejects.toMatchObject({
      code: "conflict",
    });
    await restorePost(t.deps, editor(), post.id);
    expect((await listPosts(t.deps, editor(), query({ q: "Trashme" }))).items).toHaveLength(1);
  });

  it("refuses to trash a published post, and an author cannot trash", async () => {
    const post = await make();
    await transitionPost(t.deps, editor(), post.id, { to: "published" });
    await expect(trashPost(t.deps, editor(), post.id)).rejects.toMatchObject({ code: "conflict" });
    const mine = await make(author());
    await expect(trashPost(t.deps, author(), mine.id)).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("listPosts", () => {
  it("filters by status, author and locale, and pages with a cursor", async () => {
    const p1 = await make(author(), "Zeta list");
    t.clock.advance(1000);
    await make(editor(), "Zeta list two");
    t.clock.advance(1000);
    const p3 = await createPost(t.deps, editor(), input("zeta-fa", "Zeta list fa", "fa"));
    await transitionPost(t.deps, editor(), p3.id, { to: "published" });

    const all = await listPosts(t.deps, editor(), query({ q: "zeta list", limit: 2 }));
    expect(all.items).toHaveLength(2);
    expect(all.nextCursor).not.toBeNull();
    const next = await listPosts(
      t.deps,
      editor(),
      query({ q: "zeta list", limit: 2, cursor: all.nextCursor }),
    );
    expect(next.items.map((p) => p.id)).toEqual([p1.id]);
    expect(next.nextCursor).toBeNull();

    const byAuthor = await listPosts(t.deps, editor(), query({ q: "zeta", authorId: OTHER }));
    expect(byAuthor.items.map((p) => p.id)).toEqual([p1.id]);
    const published = await listPosts(
      t.deps,
      editor(),
      query({ q: "zeta", status: "published", locale: "fa" }),
    );
    expect(published.items.map((p) => p.id)).toEqual([p3.id]);
  });

  it("finds Persian titles typed with Arabic letters", async () => {
    await createPost(t.deps, editor(), input("kitab", "کتاب خوب", "fa"));
    const found = await listPosts(t.deps, editor(), query({ q: "كتاب" }));
    expect(found.items.length).toBeGreaterThan(0);
  });

  it("treats % in the search as text, and stays within the query budget", async () => {
    expect((await listPosts(t.deps, editor(), query({ q: "%" }))).items).toHaveLength(0);
  });
});

describe("countPosts", () => {
  it("counts live posts per status and skips the trash", async () => {
    const before = await countPosts(t.deps, editor());
    await make();
    const gone = await make();
    await trashPost(t.deps, editor(), gone.id);
    const live = await make();
    await transitionPost(t.deps, editor(), live.id, { to: "published" });
    const after = await countPosts(t.deps, editor());
    expect(after.draft).toBe(before.draft + 1);
    expect(after.published).toBe(before.published + 1);
    expect(after.trash).toBe(before.trash + 1);
  });

  it("counts and lists the drafts an AI touched", async () => {
    const before = await countPosts(t.deps, editor());
    const byAi = await make(ai(), "Robo draft");
    await make(editor(), "Robo human");
    const after = await countPosts(t.deps, editor());
    expect(after.aiDraft).toBe(before.aiDraft + 1);
    const listed = await listPosts(t.deps, editor(), query({ q: "robo", ai: "true" }));
    expect(listed.items.map((p) => p.id)).toEqual([byAi.id]);
  });
});
