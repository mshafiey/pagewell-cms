import { describe, expect, it } from "vitest";
import type { ContentType } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import { aiAs, as, contentTestDeps } from "../content.test-utils.js";
import { getItems, ITEMS_BY_ID_MAX, saveItemDraft } from "./items.service.js";
import { trashItem } from "./items.trash.js";

type Note = { title: string };
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Note>)?.title === "string"
      ? { success: true as const, data: v as Note }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};

const types: Record<string, ContentType<Note>> = {};
createPluginRegistry([
  definePlugin({
    id: "notes",
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: "Notes", what: "Short notes.", adds: "two lists.", icon: "grid" },
    permissions: [
      { permission: "notes:edit_draft", roles: ["owner", "editor", "ai_assistant"] },
      { permission: "notes:publish", roles: ["owner", "editor"] },
      { permission: "notes:secret", roles: ["owner"] },
    ],
    setup(ctx) {
      const register = (name: string, edit: string) =>
        ctx.contentTypes.register({ name, label: name, fields, edit, publish: "notes:publish" });
      types.note = register("note", "notes:edit_draft");
      types.memo = register("memo", "notes:secret");
    },
  }),
]);
const note = types.note as ContentType<Note>;
const memo = types.memo as ContentType<Note>;
const draft = (title: string) => ({ locale: "en", slug: title.toLowerCase(), data: { title } });

describe("getItems", () => {
  it("reads several drafts in one query, in the order asked, without another type, the trash or unknown ids", async () => {
    const t = await contentTestDeps();
    const editor = as("editor");
    const [a, b, gone] = [
      await saveItemDraft(t.deps, editor, note, draft("A")),
      await saveItemDraft(t.deps, editor, note, draft("B")),
      await saveItemDraft(t.deps, editor, note, draft("Gone")),
    ];
    const other = await saveItemDraft(t.deps, as("owner"), memo, draft("Memo"));
    await trashItem(t.deps, editor, note, gone.id);
    t.queries.length = 0;
    const read = await getItems(t.deps, aiAs(), note, [
      b.id,
      other.id,
      gone.id,
      a.id,
      b.id,
      "01JC8X2ZQ3V5W7Y9A1B3C5D7E9",
    ]);
    expect(t.queries).toHaveLength(1);
    expect(read.map((item) => item.data.title)).toEqual(["B", "A"]);
  });

  it("asks for the type's edit permission, makes no query for no ids, and refuses too many", async () => {
    const t = await contentTestDeps();
    await expect(getItems(t.deps, as("editor"), memo, [])).rejects.toMatchObject({ code: "forbidden" });
    t.queries.length = 0;
    expect(await getItems(t.deps, as("editor"), note, [])).toEqual([]);
    expect(t.queries).toHaveLength(0);
    const many = Array.from({ length: ITEMS_BY_ID_MAX + 1 }, (_, i) => `id-${i}`);
    await expect(getItems(t.deps, as("editor"), note, many)).rejects.toMatchObject({ code: "validation" });
  });
});
