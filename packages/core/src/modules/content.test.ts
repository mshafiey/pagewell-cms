import type { BlockEnvelope, CreatePageInput, CreatePostInput } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../testing/index.js";
import { aiAs, as, contentTestDeps, recordEvents } from "./content.test-utils.js";
import { keepUnsentLanguages } from "./keep-languages.js";
import { listPageRevisions, restorePage, restorePageRevision, trashPage } from "./pages/pages.history.js";
import { createPage, getPage, listPages, transitionPage, updatePage } from "./pages/pages.service.js";
import { createPost, getPost, listPosts, transitionPost, updatePost } from "./posts/posts.service.js";
import { nextReviewNote } from "./review-note.js";

// What posts and pages share: AI language rules, review notes, hooks, page history, query counts.
let t: TestDeps;
const editor = as("editor");
const ai = aiAs("editor");
const NOW = "2026-01-01T00:00:00.000Z";
let n = 0;
const bid = () => `01J00000000000000000${String(++n).padStart(6, "0")}`;
const hero = (heading: string): BlockEnvelope => ({ id: bid(), type: "hero", data: { heading } });
const pageInput = (slug: string, heading = "Hi"): CreatePageInput => ({
  translations: [{ locale: "en", title: "About", slug, blocks: [hero(heading)] }],
});
const body = { type: "doc" as const, content: [] };
const postIn = (locale: "en" | "fa", title: string, summary?: string) => ({
  locale,
  title,
  slug: `${locale}-${title.toLowerCase()}`,
  body,
  ...(summary !== undefined && { summary }),
});
const headingOf = async (id: string) =>
  (await getPage(t.deps, editor, id)).translations[0]?.blocks[0]?.data.heading;

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("keepUnsentLanguages", () => {
  const before: { locale: string; summary?: string }[] = [
    { locale: "en", summary: "Old en" },
    { locale: "fa", summary: "Old fa" },
  ];

  it("keeps the languages and short texts the AI left out; an empty text clears", () => {
    const sent = [{ locale: "en" }, { locale: "de", summary: "Neu" }];
    expect(keepUnsentLanguages(ai, before, sent)).toEqual([
      { locale: "en", summary: "Old en" },
      { locale: "fa", summary: "Old fa" },
      { locale: "de", summary: "Neu" },
    ]);
    expect(keepUnsentLanguages(ai, before, [{ locale: "en", summary: "" }])[0]).toEqual({
      locale: "en",
      summary: "",
    });
  });

  it("lets a person's save replace the list", () => {
    expect(keepUnsentLanguages(editor, before, [{ locale: "en" }])).toEqual([{ locale: "en" }]);
  });

  it("applies to an AI post update", async () => {
    const input: CreatePostInput = { translations: [postIn("en", "Hello", "Short"), postIn("fa", "Salam")] };
    const post = await createPost(t.deps, ai, input);
    await updatePost(t.deps, ai, post.id, { translations: [postIn("en", "Hello again")] });
    const saved = await getPost(t.deps, editor, post.id);
    expect(saved.translations.map((tr) => [tr.locale, tr.title, tr.summary])).toEqual([
      ["en", "Hello again", "Short"],
      ["fa", "Salam", undefined],
    ]);
  });
});

describe("nextReviewNote", () => {
  it("keeps a note sent for review, marks the AI's, and clears it on other moves", () => {
    expect(nextReviewNote(ai, "draft", "in_review", "Please check", NOW)).toEqual({
      kind: "submitted",
      text: "Please check",
      by: ai.userId,
      at: NOW,
      byAi: true,
    });
    expect(nextReviewNote(editor, "in_review", "draft", "Fix the title", NOW)).toMatchObject({
      kind: "sent_back",
    });
    expect(nextReviewNote(editor, "in_review", "published", undefined, NOW)).toBeNull();
  });

  it("refuses a note on publish and a home page ask without a note", () => {
    expect(() => nextReviewNote(editor, "draft", "published", "Hi", NOW)).toThrow(/review or sending back/);
    expect(() => nextReviewNote(ai, "draft", "in_review", undefined, NOW, true)).toThrow(/home page/);
  });

  it("is stored on the page by a transition", async () => {
    const page = await createPage(t.deps, ai, pageInput("about"));
    const sent = await transitionPage(t.deps, ai, page.id, {
      to: "in_review",
      note: "Home?",
      makeHome: true,
    });
    expect(sent.reviewNote).toMatchObject({ kind: "submitted", makeHome: true, byAi: true });
  });
});

describe("hooks", () => {
  it("publish, a live edit and unpublish: change, publish and site-changed events", async () => {
    const post = await createPost(t.deps, editor, { translations: [postIn("en", "Hello")] });
    const seen = recordEvents(t);
    await transitionPost(t.deps, editor, post.id, { to: "published" });
    expect(seen.splice(0)).toEqual(["content:afterChange", "content:afterPublish"]);
    await updatePost(t.deps, editor, post.id, { translations: [postIn("en", "Live")] });
    expect(seen.splice(0)).toEqual(["content:afterChange", "site:changed"]);
    await transitionPost(t.deps, editor, post.id, { to: "draft" });
    expect(seen).toEqual(["content:afterChange", "site:changed"]);
  });

  it("a draft edit does not tell the live site", async () => {
    const page = await createPage(t.deps, editor, pageInput("about"));
    const seen = recordEvents(t);
    await updatePage(t.deps, editor, page.id, pageInput("about", "New"));
    expect(seen).toEqual(["content:afterChange"]);
  });
});

describe("page history", () => {
  it("lists earlier versions and puts one back; the replaced content is kept too", async () => {
    const page = await createPage(t.deps, editor, pageInput("about", "First"));
    t.clock.advance(1000);
    await updatePage(t.deps, editor, page.id, pageInput("about", "Second"));
    const [revision] = await listPageRevisions(t.deps, editor, page.id);
    expect(revision).toMatchObject({ authorId: editor.userId, viaAi: false });
    t.clock.advance(1000);
    await restorePageRevision(t.deps, editor, page.id, revision?.id ?? "");
    expect(await headingOf(page.id)).toBe("First");
    expect(await listPageRevisions(t.deps, editor, page.id)).toHaveLength(2);
  });

  it("trashes a draft page and restores it; a live page and the AI are refused", async () => {
    const page = await createPage(t.deps, editor, pageInput("about"));
    await expect(trashPage(t.deps, ai, page.id)).rejects.toMatchObject({ code: "forbidden" });
    await trashPage(t.deps, editor, page.id);
    const listed = await listPages(t.deps, editor, { limit: 9, trashed: "true", ai: "false" });
    expect(listed.items.map((p) => p.id)).toEqual([page.id]);
    await restorePage(t.deps, editor, page.id);
    await transitionPage(t.deps, editor, page.id, { to: "published" });
    await expect(trashPage(t.deps, editor, page.id)).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("queries per request", () => {
  it("creating a post", async () => {
    t.queries.length = 0;
    await createPost(t.deps, editor, { translations: [postIn("en", "Hello")] });
    // Slug check (2), the batch (post, translation), audit.
    expect(t.queries).toHaveLength(5);
  });

  it("saving a post", async () => {
    const post = await createPost(t.deps, editor, { translations: [postIn("en", "Hello")] });
    t.queries.length = 0;
    await updatePost(t.deps, editor, post.id, { translations: [postIn("en", "Hi")] });
    // Read (3), slug check (2), one guarded batch (revision, trim, row, old translations, old tags,
    // new translation), audit.
    expect(t.queries).toHaveLength(12);
  });

  it("listing posts and creating a page", async () => {
    await createPost(t.deps, editor, { translations: [postIn("en", "Hello")] });
    t.queries.length = 0;
    await listPosts(t.deps, editor, { limit: 20, trashed: "false", ai: "false" });
    expect(t.queries).toHaveLength(4);
    t.queries.length = 0;
    await createPage(t.deps, editor, pageInput("about"));
    expect(t.queries).toHaveLength(5);
  });
});
