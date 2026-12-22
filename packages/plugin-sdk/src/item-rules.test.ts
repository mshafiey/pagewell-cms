import { type ContentType, definePlugin, getItem, saveItemDraft, screenFields } from "@pagewell/plugin-sdk";
import { type PluginTest, personAs, testPlugin } from "@pagewell/plugin-sdk/testing";
import { beforeEach, describe, expect, it } from "vitest";
import { z } from "zod";

// The README's example of a content type with its own publish rule and a server-only field (ADR 0080), through the
// routes of its schema screen.

const Words = z.strictObject({ title: z.string().min(1).max(100) });
const Recipe = Words.extend({ tastedBy: z.string().max(64).optional() });

const recipes = definePlugin({
  id: "recipes",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Recipes", what: "Recipes.", adds: "a recipe list.", icon: "grid" },
  permissions: [
    { permission: "recipes:edit_draft", roles: ["editor", "ai_assistant"] },
    { permission: "recipes:publish", roles: ["editor"] },
  ],
  setup(ctx) {
    const recipe = ctx.contentTypes.register({
      name: "recipe",
      label: "Recipes",
      fields: Recipe,
      edit: "recipes:edit_draft",
      publish: "recipes:publish",
      serverFields: ["tastedBy"],
      serverFieldsOnSave: (stored, draft) => (draft.title.endsWith("?") ? {} : stored),
      checkPublish: ({ item }) => (item.data.tastedBy ? [] : ["nobody tasted this recipe"]),
    });
    ctx.screens.add({ name: "recipes", label: "Recipes", type: recipe, fields: screenFields(Words) });
    ctx.routes.admin({
      method: "POST",
      path: "/recipes/:id/taste",
      permission: "recipes:publish",
      async handler({ params, deps, actor }) {
        const { id, locale, slug, data, updatedAt } = await getItem(deps, actor, recipe, params.id ?? "");
        const input = { id, locale, slug, data, baseRevision: updatedAt };
        return saveItemDraft(deps, actor, recipe, input, { tastedBy: actor.userId });
      },
    });
  },
});

const editor = personAs("editor");
const ITEMS = "/screens/recipes/items";

describe("the rules of a content type on its schema screen", () => {
  let t: PluginTest;
  let id: string;
  const save = (data: Record<string, unknown>, item?: string) =>
    t.admin("POST", ITEMS, {
      actor: editor,
      body: { id: item, locale: "en", slug: "soup", data },
    }) as Promise<{
      id: string;
      data: unknown;
    }>;
  const publish = () => t.admin("POST", `${ITEMS}/${id}/publish`, { actor: editor });

  beforeEach(async () => {
    t = await testPlugin(recipes);
    await t.turnOn();
    ({ id } = await save({ title: "Soup", tastedBy: "forged" }));
  });

  it("a publish is refused with the plugin's reason until its own code wrote the field", async () => {
    await expect(publish()).rejects.toMatchObject({ code: "conflict", message: /nobody tasted this recipe/ });
    await t.admin("POST", `/recipes/${id}/taste`, { actor: editor });
    expect(await publish()).toMatchObject({ status: "published" });
  });

  it("a save keeps the stored field, or what the plugin makes of it", async () => {
    await t.admin("POST", `/recipes/${id}/taste`, { actor: editor });
    expect((await save({ title: "Stew" }, id)).data).toEqual({ title: "Stew", tastedBy: editor.userId });
    expect((await save({ title: "Stew?" }, id)).data).toEqual({ title: "Stew?" });
    const type = t.plugin.contentTypes[0] as ContentType;
    expect((await getItem(t.deps, editor, type, id)).data).toEqual({ title: "Stew?" });
  });
});
