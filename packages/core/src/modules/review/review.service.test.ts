import type { CreatePageInput, CreatePostInput } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { aiDraftsOnly } from "../../permissions/permissions.js";
import type { TestDeps } from "../../testing/index.js";
import { listAiNotes } from "../business/ai-notes.service.js";
import { aiAs, as, auditRows, contentTestDeps, OTHER } from "../content.test-utils.js";
import { createPage, getPage, transitionPage } from "../pages/pages.service.js";
import { createPost, getPost, transitionPost } from "../posts/posts.service.js";
import { submitManyForReview } from "./review.many.js";
import { submitForReview, withdrawSubmission } from "./review.service.js";

let t: TestDeps;
let n = 0;
const editor = as("editor");
const ai = aiAs("editor");
const postInput = (): CreatePostInput => ({
  translations: [{ locale: "en", title: "T", slug: `rv-${++n}`, body: { type: "doc", content: [] } }],
});
const pageInput = (): CreatePageInput => ({
  translations: [{ locale: "en", title: "P", slug: `rvp-${++n}`, blocks: [] }],
});
const post = () => createPost(t.deps, ai, postInput());
const page = () => createPage(t.deps, ai, pageInput());

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("submitForReview", () => {
  it("puts a draft post in review with the AI's note; a second send is a conflict", async () => {
    const p = await post();
    const sent = await submitForReview(t.deps, ai, { type: "post", id: p.id, note: "Please publish" });
    expect(sent).toMatchObject({
      status: "in_review",
      reviewNote: { kind: "submitted", text: "Please publish" },
    });
    await expect(
      submitForReview(t.deps, ai, { type: "post", id: p.id, note: "again" }),
    ).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("turns a person's send-back reason into an open AI note, closed when sent again", async () => {
    const pg = await page();
    await submitForReview(t.deps, ai, { type: "page", id: pg.id, note: "Make it the home page" });
    await transitionPage(t.deps, editor, pg.id, { to: "draft", note: "Add the opening hours first" });
    expect((await getPage(t.deps, ai, pg.id)).reviewNote).toMatchObject({ kind: "sent_back" });
    const [note] = await listAiNotes(t.deps, aiAs("owner"), { status: "open" });
    expect(note).toMatchObject({ targetType: "page", targetId: pg.id, text: "Add the opening hours first" });
    await submitForReview(t.deps, ai, { type: "page", id: pg.id, note: "Done" });
    expect(await listAiNotes(t.deps, aiAs("owner"), { status: "open" })).toEqual([]);
  });

  it("refuses a published item with the drafts-only message", async () => {
    const p = await post();
    await transitionPost(t.deps, editor, p.id, { to: "published" });
    await expect(submitForReview(t.deps, ai, { type: "post", id: p.id, note: "x" })).rejects.toMatchObject({
      code: "forbidden",
      message: aiDraftsOnly({ kind: "post", status: "published" }),
    });
  });

  it("refuses a page from an author's AI (no page rights)", async () => {
    const pg = await page();
    await expect(
      submitForReview(t.deps, aiAs("author"), { type: "page", id: pg.id, note: "x" }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("withdrawSubmission", () => {
  it("takes back what the same account sent, and clears the note", async () => {
    const p = await post();
    await submitForReview(t.deps, ai, { type: "post", id: p.id, note: "Look" });
    const back = await withdrawSubmission(t.deps, ai, { type: "post", id: p.id });
    expect(back).toMatchObject({ status: "draft", reviewNote: null });
  });

  it("refuses an item someone else sent, and one that does not wait for review", async () => {
    const p = await post();
    await expect(withdrawSubmission(t.deps, ai, { type: "post", id: p.id })).rejects.toMatchObject({
      code: "conflict",
    });
    await submitForReview(t.deps, aiAs("editor", OTHER), { type: "post", id: p.id, note: "Mine" });
    await expect(withdrawSubmission(t.deps, ai, { type: "post", id: p.id })).rejects.toMatchObject({
      code: "forbidden",
    });
  });
});

describe("submitManyForReview", () => {
  it("moves each draft alone and says why the others stay", async () => {
    const [a, b, live] = [await post(), await page(), await post()];
    await transitionPost(t.deps, editor, live.id, { to: "published" });
    const missing = "01J0000000000000000000ZZZZ";
    const items = [
      { type: "post" as const, id: a.id },
      { type: "page" as const, id: b.id },
      { type: "post" as const, id: live.id },
      { type: "page" as const, id: missing },
    ];
    const out = await submitManyForReview(t.deps, ai, items, "All four");
    expect(out.map((r) => ("error" in r ? r.error : r.status))).toEqual([
      "in_review",
      "in_review",
      aiDraftsOnly({ kind: "post", status: "published" }),
      "No page with this id",
    ]);
    expect((await getPost(t.deps, ai, a.id)).reviewNote).toMatchObject({ text: "All four", byAi: true });
    expect(await auditRows(t, "post.transition")).toHaveLength(2);
  });

  it("runs the same number of queries for 2 items as for 20", async () => {
    const count = async (k: number) => {
      const items = [];
      for (let i = 0; i < k; i++) items.push({ type: "post" as const, id: (await post()).id });
      t.queries.length = 0;
      await submitManyForReview(t.deps, ai, items, "Batch");
      return t.queries.length;
    };
    const small = await count(2);
    // 20 audit rows need 3 inserts instead of 1 (bound-value limit).
    expect(await count(20)).toBe(small + 2);
  });

  it("closes the open notes of the items it moves", async () => {
    const p = await post();
    await submitForReview(t.deps, ai, { type: "post", id: p.id, note: "Look" });
    await transitionPost(t.deps, editor, p.id, { to: "draft", note: "Fix the title" });
    await submitManyForReview(t.deps, ai, [{ type: "post", id: p.id }], "Fixed");
    expect(await listAiNotes(t.deps, aiAs("owner"), { status: "open" })).toEqual([]);
  });
});
