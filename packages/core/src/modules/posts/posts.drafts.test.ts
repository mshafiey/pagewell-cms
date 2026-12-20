import { beforeEach, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import type { TestDeps } from "../../testing/index.js";
import { contentTestDeps, USER } from "../content.test-utils.js";
import { createPostDraft, textDoc } from "./posts.drafts.js";
import { getPost, transitionPost } from "./posts.service.js";

let t: TestDeps;
const editor: Actor = { type: "user", userId: USER, role: "editor" };
const ai: Actor = { type: "ai", userId: USER, role: "editor", clientId: "c" };
const tip = (extra: Record<string, unknown> = {}) => ({
  translations: [
    {
      locale: "en",
      title: "Bridge closed tonight",
      bodyText: "Seen at 6.\nNo cars.\n\nAsk the city.",
      ...extra,
    },
  ],
});

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("post drafts from plugins", () => {
  it("makes a draft with a slug from the title and plain text as paragraphs", async () => {
    const post = await createPostDraft(t.deps, ai, tip());
    expect(post.status).toBe("draft");
    expect(post.translations[0]?.slug).toBe("bridge-closed-tonight");
    expect(post.translations[0]?.body).toEqual(textDoc("Seen at 6.\nNo cars.\n\nAsk the city."));
  });

  it("keeps markup in plain text as text, never as HTML", () => {
    const doc = textDoc("<b>bold</b>\n\n<script>x</script>");
    expect(doc.content).toEqual([
      { type: "paragraph", content: [{ type: "text", text: "<b>bold</b>" }] },
      { type: "paragraph", content: [{ type: "text", text: "<script>x</script>" }] },
    ]);
  });

  it("gives a taken title slug a short ending, and refuses a taken slug the plugin chose", async () => {
    const first = await createPostDraft(t.deps, editor, tip());
    const second = await createPostDraft(t.deps, editor, tip());
    expect(second.translations[0]?.slug).toMatch(/^bridge-closed-tonight-[0-9a-z]{6}$/);
    expect(second.id).not.toBe(first.id);
    await expect(
      createPostDraft(t.deps, editor, tip({ slug: "bridge-closed-tonight" })),
    ).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("refuses body and bodyText together, and fields it does not know (no status)", async () => {
    const both = tip({ body: { type: "doc", content: [] } });
    await expect(createPostDraft(t.deps, editor, both)).rejects.toMatchObject({ code: "validation" });
    await expect(createPostDraft(t.deps, editor, { ...tip(), status: "published" })).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("leaves the publish to a person: the AI cannot make the draft live", async () => {
    const post = await createPostDraft(t.deps, ai, tip());
    await expect(transitionPost(t.deps, ai, post.id, { to: "published" })).rejects.toMatchObject({
      code: "forbidden",
    });
    expect((await getPost(t.deps, editor, post.id)).status).toBe("draft");
  });
});
