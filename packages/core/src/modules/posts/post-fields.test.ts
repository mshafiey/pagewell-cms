import type { RichTextDoc } from "@pagewell/schemas";
import { eq } from "drizzle-orm";
import { describe, expect, it } from "vitest";
import { posts } from "../../db/schema/index.js";
import type { PluginContext } from "../../plugins/contract.js";
import { tiny, withSetup } from "../../plugins/plugins.test-utils.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { changedAfterSubmit } from "../approvals/approvals.service.js";
import { aiAs, as, auditRows, contentTestDeps, meanwhile, OTHER } from "../content.test-utils.js";
import { proposePostChange } from "../proposals/proposals.change.js";
import { OLD_CHANGE } from "../proposals/proposals.old.js";
import { approveProposal, listWaitingProposals } from "../proposals/proposals.service.js";
import { updateSettings } from "../settings/settings.service.js";
import {
  describedPluginFieldsOf,
  readPostPluginFields,
  savePostPluginFields,
} from "./post-fields.service.js";
import { createPost, getPost, transitionPost, updatePost } from "./posts.service.js";

// Plugin fields on core posts: saved by people, checked by the plugin's schema, read by the AI.

type Note = { note: string };
const noteSchema = {
  safeParse: (v: unknown) => {
    const note = (v as Partial<Note> | null)?.note;
    return typeof note === "string" && note.length <= 200
      ? { success: true as const, data: { note } }
      : { success: false as const, error: { issues: [{ path: ["note"], message: "Write a short note" }] } };
  },
};
const fields = [{ key: "note", label: "Note", kind: "textarea" as const, maxLength: 200 }];
const add = (ctx: PluginContext) =>
  ctx.postFields.add({
    label: "Corrections",
    description: "What was corrected and when.",
    schema: noteSchema,
    fields,
  });

createPluginRegistry([withSetup("fixes", add)]);

const doc: RichTextDoc = {
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }],
};
async function site(on = true): Promise<TestDeps> {
  const t = await contentTestDeps();
  if (on) await updateSettings(t.deps, as("owner"), { plugins: { fixes: "on" } });
  return t;
}
const newPost = (t: TestDeps, role: "author" | "editor" = "editor", userId?: string) =>
  createPost(t.deps, as(role, userId), {
    translations: [
      { locale: "en", title: "Storm", slug: `storm-${Math.random().toString(36).slice(2, 7)}`, body: doc },
    ],
  });

describe("plugin fields on posts", () => {
  it("saves a person's fields after the plugin's schema checks them, and reads them back", async () => {
    const t = await site();
    const post = await newPost(t);
    const saved = await savePostPluginFields(t.deps, as("editor"), post.id, "fixes", { note: "Date fixed." });
    expect(saved.data).toEqual({ note: "Date fixed." });
    expect(await readPostPluginFields(t.deps, as("author"), post.id)).toEqual({
      fixes: { note: "Date fixed." },
    });
    expect(await auditRows(t, "post.update")).toHaveLength(1);
    await expect(
      savePostPluginFields(t.deps, as("editor"), post.id, "fixes", { note: 5 }),
    ).rejects.toMatchObject({ code: "validation" });
  });

  it("refuses the AI, a plugin that is off and a plugin without post fields", async () => {
    const t = await site();
    const post = await newPost(t);
    const body = { note: "x" };
    await expect(savePostPluginFields(t.deps, aiAs("owner"), post.id, "fixes", body)).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(savePostPluginFields(t.deps, as("editor"), post.id, "other", body)).rejects.toMatchObject({
      code: "not_found",
    });
    const off = await site(false);
    const offPost = await newPost(off);
    await expect(
      savePostPluginFields(off.deps, as("editor"), offPost.id, "fixes", body),
    ).rejects.toMatchObject({
      code: "not_found",
    });
    expect(await readPostPluginFields(off.deps, as("editor"), offPost.id)).toEqual({});
  });

  it("needs the post's own rights: another writer's post, or a live one without publish rights, is refused", async () => {
    const t = await site();
    const others = await newPost(t, "author", OTHER);
    await expect(
      savePostPluginFields(t.deps, as("author"), others.id, "fixes", { note: "x" }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
    const mine = await newPost(t, "author");
    await transitionPost(t.deps, as("editor"), mine.id, { to: "published" });
    await expect(
      savePostPluginFields(t.deps, as("author"), mine.id, "fixes", { note: "x" }),
    ).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("a save is a new version of the post: an approval of the version before it is refused", async () => {
    const t = await site();
    const post = await newPost(t);
    const sent = await transitionPost(t.deps, as("editor"), post.id, { to: "in_review", note: "Ready" });
    t.clock.advance(1000);
    await savePostPluginFields(t.deps, as("editor"), post.id, "fixes", { note: "Changed after." });
    const approve = (baseRevision: string) =>
      transitionPost(t.deps, as("editor"), post.id, { to: "published", baseRevision });
    await expect(approve(sent.updatedAt)).rejects.toMatchObject({ code: "conflict" });
    const now = await getPost(t.deps, as("editor"), post.id);
    expect(changedAfterSubmit(now)).toBe(now.updatedAt);
    expect(await approve(now.updatedAt)).toMatchObject({ status: "published" });
  });

  it("a save over a version the person never saw is refused; the answer names the version to save over next", async () => {
    const t = await site();
    const post = await newPost(t);
    const save = (note: string, baseRevision: string) =>
      savePostPluginFields(t.deps, as("editor"), post.id, "fixes", { note }, baseRevision);
    t.clock.advance(1000);
    const first = await save("First.", post.updatedAt);
    expect(first.updatedAt).toBe((await getPost(t.deps, as("editor"), post.id)).updatedAt);
    await expect(save("Over it.", post.updatedAt)).rejects.toMatchObject({
      code: "conflict",
      message: "The post changed. Read it again, then make your change.",
    });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({ fixes: { note: "First." } });
    t.clock.advance(1000);
    expect(await save("Second.", first.updatedAt)).toMatchObject({ data: { note: "Second." } });
  });

  it("a save makes a waiting AI change of the post old: a person cannot approve it any more", async () => {
    const t = await site();
    const { id } = await newPost(t);
    await transitionPost(t.deps, as("editor"), id, { to: "published" });
    const ask = { id, change: { tagIds: [] }, note: "Fewer tags" };
    const proposal = await proposePostChange(t.deps, aiAs(), ask);
    t.clock.advance(1000);
    await savePostPluginFields(t.deps, as("editor"), id, "fixes", { note: "Date fixed." });
    expect(await listWaitingProposals(t.deps, as("owner"))).toMatchObject([{ id: proposal.id, old: true }]);
    await expect(
      approveProposal(t.deps, as("owner"), proposal.id, { updatedAt: proposal.updatedAt }),
    ).rejects.toMatchObject({ code: "conflict", message: OLD_CHANGE });
  });

  it("writes nothing when the post's words change between the check and the save", async () => {
    const t = await site();
    const post = await newPost(t);
    meanwhile(t, () => {
      t.clock.advance(1000);
      return updatePost(t.deps, as("editor"), post.id, { tagIds: [] });
    });
    await expect(
      savePostPluginFields(t.deps, as("editor"), post.id, "fixes", { note: "x" }),
    ).rejects.toMatchObject({ code: "conflict" });
    expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({});
  });

  it("writes nothing when the post goes live or to the trash between the check and the save", async () => {
    for (const change of [{ status: "published" as const }, { trashedAt: "2026-01-01T00:00:00.000Z" }]) {
      const t = await site();
      const post = await newPost(t, "author");
      meanwhile(t, () => t.deps.db.update(posts).set(change).where(eq(posts.id, post.id)));
      await expect(
        savePostPluginFields(t.deps, as("author"), post.id, "fixes", { note: "x" }),
      ).rejects.toMatchObject({ code: "conflict" });
      expect(await readPostPluginFields(t.deps, as("editor"), post.id)).toEqual({});
      expect(await auditRows(t, "post.update")).toHaveLength(0);
    }
  });

  it("shows the AI each plugin's label and description with its data", async () => {
    const t = await site();
    const post = await newPost(t);
    expect(await describedPluginFieldsOf(t.deps, post.id)).toEqual({
      fixes: { label: "Corrections", about: "What was corrected and when.", data: null },
    });
  });

  it("refuses at start a bad label, a bad perLocale, a bad form and a second call", () => {
    let n = 0;
    const make = (setup: (ctx: PluginContext) => void) => () =>
      createPluginRegistry([{ ...tiny(`pfbad${++n}`), permissions: [], setup }]);
    const def = { label: "Corrections", description: "Notes.", schema: noteSchema, fields };
    expect(make((ctx) => ctx.postFields.add({ ...def, label: "" }))).toThrow(/label/);
    expect(make((ctx) => ctx.postFields.add({ ...def, perLocale: "yes" as never }))).toThrow(/perLocale/);
    expect(
      make((ctx) => ctx.postFields.add({ ...def, fields: [{ key: "a", label: "A", kind: "choice" }] })),
    ).toThrow(/choices go with choice/);
    expect(
      make((ctx) => {
        ctx.postFields.add(def);
        ctx.postFields.add(def);
      }),
    ).toThrow();
  });
});
