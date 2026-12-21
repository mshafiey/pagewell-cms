import { eq } from "drizzle-orm";
import { beforeEach, describe, expect, it } from "vitest";
import { guestAnswers, posts, previewLinks } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { sha256Hex } from "../auth/crypto.js";
import { aiAs, as, auditRows, contentTestDeps, OTHER } from "../content.test-utils.js";
import { createPost, transitionPost, trashPost } from "../posts/posts.service.js";
import { deleteForever } from "../trash/trash.service.js";
import {
  answerPreviewLink,
  type GuestAnswerEvent,
  listGuestAnswers,
  openAnswerLink,
} from "./preview-links.answer.js";
import { insertAnswerOnce } from "./preview-links.repo.js";
import { createPreviewLink, openPreviewLink, revokePreviewLink } from "./preview-links.service.js";

let t: TestDeps;
const DAY = 24 * 60 * 60 * 1000;
const owner = as("owner");
const doc = {
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text: "Body" }] }],
};

const draftPost = (slug = "draft") =>
  createPost(t.deps, owner, { translations: [{ locale: "en", title: "Draft", slug, body: doc }] });
const tokenOf = (path: string) => path.split("/").pop() as string;
const askAnswer = (id: string, extra = {}) =>
  createPreviewLink(t.deps, owner, { kind: "post", id, locale: "en", asksAnswer: true, ...extra });
const answers = async (id: string) => (await listGuestAnswers(t.deps, owner, { kind: "post", id })).answers;

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("answer links", () => {
  it("are made with the answer address and stored by SHA-256 only", async () => {
    const post = await draftPost();
    const { link, path } = await askAnswer(post.id);
    expect(link.asksAnswer).toBe(true);
    expect(path).toMatch(/^\/preview\/answer\/[A-Za-z0-9_-]{43}$/);
    const [row] = await t.deps.db.select().from(previewLinks);
    expect(row?.tokenHash).toBe(await sha256Hex(tokenOf(path)));
    expect(JSON.stringify(row)).not.toContain(tokenOf(path));
  });

  it("are refused to the AI, like every guest link", async () => {
    const post = await draftPost();
    await expect(
      createPreviewLink(t.deps, aiAs("owner"), { kind: "post", id: post.id, locale: "en", asksAnswer: true }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });

  it("take no answer through a plain preview link", async () => {
    const post = await draftPost();
    const { path } = await createPreviewLink(t.deps, owner, { kind: "post", id: post.id, locale: "en" });
    expect(await openAnswerLink(t.deps, tokenOf(path))).toBeNull();
    expect(await answerPreviewLink(t.deps, tokenOf(path), { decision: "approve" })).toBeNull();
  });
});

describe("answerPreviewLink", () => {
  it("records one answer for the link's own draft, audits it and ends the link", async () => {
    const post = await draftPost();
    const { path } = await askAnswer(post.id);
    const heard: GuestAnswerEvent[] = [];
    t.deps.hooks.on("preview_link:answered", (a) => void heard.push(a));
    const answer = await answerPreviewLink(t.deps, tokenOf(path), {
      decision: "changes",
      note: "Fix\r\nthe year",
    });
    expect(answer).toMatchObject({
      kind: "post",
      targetId: post.id,
      askedBy: owner.userId,
      note: "Fix\nthe year",
    });
    const { askedBy: _, ...shared } = answer ?? { askedBy: "" };
    expect(heard).toEqual([shared]);
    expect(await answers(post.id)).toEqual([answer]);
    const [audit] = await auditRows(t, "preview_link.answer");
    expect(audit).toMatchObject({ actorType: "system", targetId: post.id, meta: { decision: "changes" } });
    expect(JSON.stringify(audit)).not.toContain("the year");
    expect(await openPreviewLink(t.deps, tokenOf(path))).toBeNull();
  });

  it("keeps exactly one of two answers sent at the same time", async () => {
    const post = await draftPost();
    const token = tokenOf((await askAnswer(post.id)).path);
    const both = await Promise.all([
      answerPreviewLink(t.deps, token, { decision: "approve" }),
      answerPreviewLink(t.deps, token, { decision: "changes" }),
    ]);
    expect(both.filter(Boolean)).toHaveLength(1);
    expect(await t.deps.db.select().from(guestAnswers)).toHaveLength(1);
    expect(await answerPreviewLink(t.deps, token, { decision: "approve" })).toBeNull();
  });

  it("takes nothing once the link ran out", async () => {
    const post = await draftPost();
    const { path } = await askAnswer(post.id, { days: 1 });
    t.clock.advance(DAY);
    expect(await answerPreviewLink(t.deps, tokenOf(path), { decision: "approve" })).toBeNull();
    expect(await answers(post.id)).toEqual([]);
  });

  it("takes nothing once the link was revoked or the draft went live", async () => {
    const post = await draftPost();
    const revoked = await askAnswer(post.id);
    await revokePreviewLink(t.deps, owner, revoked.link.id);
    const live = await askAnswer(post.id);
    await transitionPost(t.deps, owner, post.id, { to: "published" });
    for (const { path } of [revoked, live]) {
      expect(await answerPreviewLink(t.deps, tokenOf(path), { decision: "approve" })).toBeNull();
    }
  });

  it("takes nothing, and tells no plugin, once the draft is trashed, deleted for good or live", async () => {
    const heard: unknown[] = [];
    t.deps.hooks.on("preview_link:answered", (a) => void heard.push(a));
    const trashed = await draftPost("trashed");
    const inTrash = await askAnswer(trashed.id);
    await trashPost(t.deps, owner, trashed.id);
    const purged = await draftPost("purged");
    const gone = await askAnswer(purged.id);
    await trashPost(t.deps, owner, purged.id);
    await deleteForever(t.deps, owner, "post", purged.id);
    const live = await draftPost("live");
    const published = await askAnswer(live.id);
    await transitionPost(t.deps, owner, live.id, { to: "published" });
    for (const { path } of [inTrash, gone, published]) {
      expect(await openAnswerLink(t.deps, tokenOf(path))).toBeNull();
      expect(await answerPreviewLink(t.deps, tokenOf(path), { decision: "approve" })).toBeNull();
    }
    expect(await t.deps.db.select().from(guestAnswers)).toEqual([]);
    expect(heard).toEqual([]);
  });

  it("writes nothing when the draft left the drafts between the check and the write", async () => {
    const post = await draftPost();
    const link = await openAnswerLink(t.deps, tokenOf((await askAnswer(post.id)).path));
    if (!link) throw new Error("the link should be open");
    // Straight to the row: the trash service also ends the links, and this checks the guard alone.
    await t.deps.db.update(posts).set({ trashedAt: t.clock.now() }).where(eq(posts.id, post.id));
    const { createdBy: askedBy, id: linkId, ...about } = link;
    const row = { ...about, id: t.deps.ids.newId(), askedBy, linkId, decision: "approve" as const };
    expect(await insertAnswerOnce(t.deps.db, { ...row, note: null, answeredAt: t.clock.now() }, [])).toBe(
      false,
    );
    expect(await t.deps.db.select().from(guestAnswers)).toEqual([]);
  });

  it("deletes a draft's links and answers when the draft is deleted for good", async () => {
    const post = await draftPost();
    await answerPreviewLink(t.deps, tokenOf((await askAnswer(post.id)).path), { decision: "approve" });
    await askAnswer(post.id);
    await trashPost(t.deps, owner, post.id);
    await deleteForever(t.deps, owner, "post", post.id);
    expect(await t.deps.db.select().from(guestAnswers)).toEqual([]);
    expect(await t.deps.db.select().from(previewLinks)).toEqual([]);
  });

  it("answers about its own draft only: another draft's list stays empty", async () => {
    const shared = await draftPost();
    const other = await draftPost("other");
    await answerPreviewLink(t.deps, tokenOf((await askAnswer(shared.id)).path), { decision: "approve" });
    expect(await answers(other.id)).toEqual([]);
    expect(await answers(shared.id)).toHaveLength(1);
  });

  it("refuses HTML, control characters and long notes before it looks at the link", async () => {
    const wrong = "a".repeat(43);
    for (const note of ["<script>alert(1)</script>", "a\u202Eb", "x".repeat(1001)]) {
      await expect(answerPreviewLink(t.deps, wrong, { decision: "approve", note })).rejects.toThrow();
    }
    await expect(answerPreviewLink(t.deps, wrong, { decision: "maybe" as "approve" })).rejects.toThrow();
  });

  it("finds nothing for a wrong or malformed secret", async () => {
    expect(await answerPreviewLink(t.deps, "a".repeat(43), { decision: "approve", note: "" })).toBeNull();
    expect(await answerPreviewLink(t.deps, "short", { decision: "approve" })).toBeNull();
  });
});

describe("listGuestAnswers", () => {
  it("shows the answers to whoever may edit the draft, the AI included", async () => {
    const post = await draftPost();
    await answerPreviewLink(t.deps, tokenOf((await askAnswer(post.id)).path), { decision: "approve" });
    const query = { kind: "post" as const, id: post.id };
    expect(await listGuestAnswers(t.deps, aiAs("owner"), query)).toMatchObject({ more: false });
    expect((await listGuestAnswers(t.deps, aiAs("owner"), query)).answers).toHaveLength(1);
    await expect(listGuestAnswers(t.deps, as("author", OTHER), query)).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("keeps the answers after the draft went live", async () => {
    const post = await draftPost();
    await answerPreviewLink(t.deps, tokenOf((await askAnswer(post.id)).path), { decision: "approve" });
    await transitionPost(t.deps, owner, post.id, { to: "published" });
    expect(await answers(post.id)).toHaveLength(1);
  });
});
