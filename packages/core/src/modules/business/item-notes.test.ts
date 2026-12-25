import { AI_NOTES_OPEN_MAX } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { type ContentType, definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps } from "../content.test-utils.js";
import { getItem, publishItem, saveItemDraft } from "../items/items.service.js";
import { trashItem } from "../items/items.trash.js";
import { addAiNote, finishAiNote, getItemNote, listAiNotes, saveItemNote } from "./ai-notes.service.js";

type Memo = { title: string };
const fields = { safeParse: (v: unknown) => ({ success: true as const, data: v as Memo }) };
let memo: ContentType<Memo> | undefined;
createPluginRegistry([
  definePlugin({
    id: "memos",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Memos", what: "Short memos.", adds: "a memo list.", icon: "grid" },
    permissions: [
      { permission: "memos:edit_draft", roles: ["owner", "editor", "ai_assistant"] },
      { permission: "memos:publish", roles: ["owner", "editor"] },
    ],
    setup(ctx) {
      const rights = { edit: "memos:edit_draft", publish: "memos:publish" };
      memo = ctx.contentTypes.register({ name: "memo", label: "Memos", fields, ...rights });
    },
  }),
]);
const type = memo as ContentType<Memo>;
const owner = as("owner");
const ai = aiAs("owner");

let t: TestDeps;
let id: string;
const item = (slug: string) =>
  saveItemDraft(t.deps, owner, type, { locale: "en", slug, data: { title: "Hello" } });

beforeEach(async () => {
  t = await contentTestDeps();
  id = (await item("first")).id;
});

describe("the AI note of a plugin item", () => {
  it("is one open note: a second save changes its text, an empty one removes it", async () => {
    expect(await getItemNote(t.deps, owner, id)).toBeNull();
    const first = await saveItemNote(t.deps, owner, id, { text: "Longer" });
    const second = await saveItemNote(t.deps, owner, id, { text: "Longer\nیادداشت دوم" });
    expect(second).toMatchObject({ id: first?.id, targetType: "item", targetId: id, status: "open" });
    expect(await listAiNotes(t.deps, owner)).toHaveLength(1);
    expect((await getItemNote(t.deps, owner, id))?.text).toBe("Longer\nیادداشت دوم");
    expect(await auditRows(t, "ai_note.edited")).toHaveLength(1);

    expect(await saveItemNote(t.deps, owner, id, { text: " " })).toBeNull();
    expect(await listAiNotes(t.deps, owner)).toEqual([]);
  });

  it("writes nothing when the text is the same or there is nothing to remove", async () => {
    expect(await saveItemNote(t.deps, owner, id, { text: "" })).toBeNull();
    await saveItemNote(t.deps, owner, id, { text: "Longer" });
    await saveItemNote(t.deps, owner, id, { text: "Longer" });
    expect(await auditRows(t, "ai_note.edited")).toEqual([]);
    expect(await auditRows(t, "ai_note.added")).toHaveLength(1);
  });

  it("changes neither the item nor what visitors see", async () => {
    await publishItem(t.deps, owner, type, id);
    const before = await getItem(t.deps, owner, type, id);
    await saveItemNote(t.deps, owner, id, { text: "Longer" });
    expect(await getItem(t.deps, owner, type, id)).toEqual(before);
  });

  it("tells the AI which item it is about; after it is done the next text is a new note", async () => {
    const note = await saveItemNote(t.deps, owner, id, { text: "Longer" });
    const [open] = await listAiNotes(t.deps, ai, { status: "open" });
    expect(open).toMatchObject({ targetId: id, item: { type: "memos:memo", locale: "en", slug: "first" } });
    await finishAiNote(t.deps, ai, note?.id ?? "");
    expect(await getItemNote(t.deps, owner, id)).toBeNull();
    const next = await saveItemNote(t.deps, owner, id, { text: "Shorter" });
    expect(next?.id).not.toBe(note?.id);
    expect(await listAiNotes(t.deps, owner)).toHaveLength(2);
  });

  it("is never written by the AI or by someone who may not leave notes", async () => {
    await saveItemNote(t.deps, owner, id, { text: "Longer" });
    for (const actor of [ai, as("editor")]) {
      await expect(saveItemNote(t.deps, actor, id, { text: "x" })).rejects.toMatchObject({
        code: "forbidden",
      });
    }
    await expect(getItemNote(t.deps, as("editor"), id)).rejects.toMatchObject({ code: "forbidden" });
    expect((await getItemNote(t.deps, owner, id))?.text).toBe("Longer");
  });

  it("is done when the item goes to the trash, and refused for an item that is not there", async () => {
    await saveItemNote(t.deps, owner, id, { text: "Longer" });
    await trashItem(t.deps, owner, type, id);
    expect(await listAiNotes(t.deps, ai, { status: "open" })).toEqual([]);
    const gone = { code: "not_found" };
    await expect(saveItemNote(t.deps, owner, id, { text: "x" })).rejects.toMatchObject(gone);
    await expect(
      saveItemNote(t.deps, owner, "01J00000000000000000000009", { text: "x" }),
    ).rejects.toMatchObject(gone);
  });

  it("cannot be made as a second note through the list of all notes", async () => {
    const input = { text: "x", targetType: "item", targetId: id };
    await expect(addAiNote(t.deps, owner, input)).rejects.toMatchObject({ name: "ZodError" });
  });

  it("has its own limit, so many items to improve never block a note for the site", async () => {
    for (let i = 0; i < AI_NOTES_OPEN_MAX; i++)
      await saveItemNote(t.deps, owner, (await item(`m-${i}`)).id, { text: "Longer" });
    await expect(saveItemNote(t.deps, owner, id, { text: "x" })).rejects.toMatchObject({ code: "conflict" });
    expect((await addAiNote(t.deps, owner, { text: "For the site" })).status).toBe("open");
  });
});
