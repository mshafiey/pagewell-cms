import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { listAiNotes } from "../business/ai-notes.service.js";
import { aiAs, as, contentTestDeps } from "../content.test-utils.js";
import { createPost, getPost, transitionPost, updatePost } from "../posts/posts.service.js";
import { updateSettings } from "../settings/settings.service.js";
import { listTagList } from "../taxonomy/taxonomy.service.js";
import { getProposalChanges, proposePostChange } from "./proposals.change.js";
import {
  approveProposal,
  listOpenProposals,
  listWaitingProposals,
  propose,
  sendBackProposal,
} from "./proposals.service.js";

let t: TestDeps;
const owner = as("owner");
const ai = aiAs("editor");
const tag = (en: string, fa: string) => ({
  translations: [
    { locale: "en" as const, name: en, slug: en.toLowerCase() },
    { locale: "fa" as const, name: fa, slug: fa },
  ],
});
const proposeTag = (note = "For the spring posts") =>
  propose(t.deps, ai, { kind: "tag", data: tag("Spring", "بهار"), note });

beforeEach(async () => {
  t = await contentTestDeps();
  await updateSettings(t.deps, owner, { locales: ["en", "fa"], defaultLocale: "en" });
});

describe("category and tag proposals", () => {
  it("lets the AI propose a tag; nothing is created until a person approves", async () => {
    const p = await proposeTag();
    expect(p).toMatchObject({ kind: "tag", state: "waiting", resultId: null });
    expect(await listTagList(t.deps, owner)).toEqual([]);
    expect(await listWaitingProposals(t.deps, ai)).toEqual([]);
    const done = await approveProposal(t.deps, owner, p.id, { updatedAt: p.updatedAt });
    expect(done.state).toBe("approved");
    expect((await listTagList(t.deps, owner)).map((x) => x.id)).toEqual([done.resultId]);
  });

  it("refuses the AI an approve or a send back, and a proposal missing a site language", async () => {
    const p = await proposeTag();
    await expect(approveProposal(t.deps, ai, p.id, { updatedAt: p.updatedAt })).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(sendBackProposal(t.deps, ai, p.id, { note: "No" })).rejects.toMatchObject({
      code: "forbidden",
    });
    const half = { translations: [{ locale: "en" as const, name: "Solo", slug: "solo" }] };
    await expect(propose(t.deps, ai, { kind: "tag", data: half, note: "x" })).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("approves only the version the person saw, and only once", async () => {
    const p = await proposeTag();
    t.clock.advance(1000);
    const changed = await propose(t.deps, ai, {
      kind: "tag",
      data: tag("Summer", "تابستان"),
      note: "Better",
      proposalId: p.id,
    });
    await expect(approveProposal(t.deps, owner, p.id, { updatedAt: p.updatedAt })).rejects.toMatchObject({
      code: "conflict",
    });
    await approveProposal(t.deps, owner, p.id, { updatedAt: changed.updatedAt });
    await expect(
      approveProposal(t.deps, owner, p.id, { updatedAt: changed.updatedAt }),
    ).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("sends back with a note the AI reads; sending it again closes the note", async () => {
    const p = await proposeTag();
    await sendBackProposal(t.deps, owner, p.id, { note: "Use a season name the readers know" });
    const [note] = await listAiNotes(t.deps, aiAs("owner"), { status: "open" });
    expect(note).toMatchObject({ targetType: "proposal", targetId: p.id });
    expect((await listOpenProposals(t.deps, ai)).map((x) => x.state)).toEqual(["sent_back"]);
    await propose(t.deps, ai, { kind: "tag", data: tag("Spring", "بهار"), note: "Again", proposalId: p.id });
    expect(await listAiNotes(t.deps, aiAs("owner"), { status: "open" })).toEqual([]);
  });

  it("refuses a change to someone else's proposal", async () => {
    const p = await proposeTag();
    const other = aiAs("editor", "01J00000000000000000000002");
    await expect(
      propose(t.deps, other, { kind: "tag", data: tag("X", "ایکس"), note: "x", proposalId: p.id }),
    ).rejects.toMatchObject({ code: "forbidden" });
  });
});

describe("a change to a live post", () => {
  const body = { type: "doc" as const, content: [] };
  const livePost = async () => {
    const post = await createPost(t.deps, owner, {
      translations: [{ locale: "en", title: "Old", slug: "old", body }],
    });
    return transitionPost(t.deps, owner, post.id, { to: "published" });
  };

  it("keeps the live post as it is until a person approves the change", async () => {
    const post = await livePost();
    const change = { translations: [{ locale: "en" as const, title: "New", slug: "old", body }] };
    const p = await proposePostChange(t.deps, ai, { id: post.id, change, note: "A clearer title" });
    expect((await getPost(t.deps, owner, post.id)).translations[0]?.title).toBe("Old");
    const lines = await getProposalChanges(t.deps, owner, p.id);
    expect(lines).toMatchObject({ type: "post", id: post.id, isNew: false });
    await approveProposal(t.deps, owner, p.id, { updatedAt: p.updatedAt });
    expect((await getPost(t.deps, owner, post.id)).translations[0]?.title).toBe("New");
  });

  it("shows the owner a proposed featured mark, and sets it on approval only", async () => {
    const post = await livePost();
    const p = await proposePostChange(t.deps, ai, { id: post.id, change: { featured: true }, note: "Big" });
    expect((await getPost(t.deps, owner, post.id)).featured).toBe(false);
    expect((await getProposalChanges(t.deps, owner, p.id)).other).toEqual(["Featured"]);
    await approveProposal(t.deps, owner, p.id, { updatedAt: p.updatedAt });
    expect((await getPost(t.deps, owner, post.id)).featured).toBe(true);
  });

  it("cannot be approved after a person changed the post meanwhile", async () => {
    const post = await livePost();
    const change = { translations: [{ locale: "en" as const, title: "New", slug: "old", body }] };
    const p = await proposePostChange(t.deps, ai, { id: post.id, change, note: "x" });
    t.clock.advance(1000);
    await updatePost(t.deps, owner, post.id, {
      translations: [{ locale: "en", title: "Mine", slug: "old", body }],
    });
    expect((await listWaitingProposals(t.deps, owner))[0]?.old).toBe(true);
    await expect(approveProposal(t.deps, owner, p.id, { updatedAt: p.updatedAt })).rejects.toMatchObject({
      code: "conflict",
    });
    expect((await listWaitingProposals(t.deps, owner))[0]?.state).toBe("waiting");
  });

  it("refuses a change proposal for a draft (the AI edits drafts directly)", async () => {
    const post = await createPost(t.deps, ai, {
      translations: [{ locale: "en", title: "D", slug: "d", body }],
    });
    await expect(
      proposePostChange(t.deps, ai, { id: post.id, change: { translations: [] }, note: "x" }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});
