import { definePlugin, getItem, saveItemDraft, screenFields } from "@pagewell/plugin-sdk";
import { personAs, testPlugin } from "@pagewell/plugin-sdk/testing";
import { expect, it } from "vitest";
import { z } from "zod";

// The README's example of a content type with its own rules (ADR 0080). What the rules do is tested in core.

const RecipeWords = z.strictObject({ title: z.string().min(1).max(100) });
const RecipeFields = RecipeWords.extend({ tastedBy: z.string().max(64).optional() });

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
      fields: RecipeFields,
      edit: "recipes:edit_draft",
      publish: "recipes:publish",
      serverFields: ["tastedBy"],
      serverFieldsOnSave: () => [],
      checkPublish: ({ item }) => (item.data.tastedBy ? [] : ["nobody tasted this recipe"]),
    });
    ctx.screens.add({ name: "recipes", label: "Recipes", type: recipe, fields: screenFields(RecipeWords) });
    ctx.routes.admin({
      method: "POST",
      path: "/recipes/:id/taste",
      permission: "recipes:publish",
      input: z.strictObject({ baseRevision: z.iso.datetime() }),
      async handler({ input, params, deps, actor }) {
        const { id, locale, slug, data } = await getItem(deps, actor, recipe, params.id ?? "");
        const draft = { id, locale, slug, data, baseRevision: input.baseRevision };
        return saveItemDraft(deps, actor, recipe, draft, { tastedBy: actor.userId });
      },
    });
  },
});

it("a sign-off counts only for the version the person saw, and ends with the next save", async () => {
  const t = await testPlugin(recipes);
  await t.turnOn();
  const actor = personAs("editor");
  const items = "/screens/recipes/items";
  type Saved = { id: string; updatedAt: string };
  const save = (title: string, id?: string) => {
    t.clock.advance(1000);
    const body = { id, locale: "en", slug: "soup", data: { title } };
    return t.admin("POST", items, { actor, body }) as Promise<Saved>;
  };
  const taste = ({ id, updatedAt }: Saved) =>
    t.admin("POST", `/recipes/${id}/taste`, { actor, body: { baseRevision: updatedAt } });

  const seen = await save("Soup");
  const newer = await save("Stew", seen.id);
  await expect(taste(seen)).rejects.toMatchObject({ code: "conflict" });
  await taste(newer);
  await save("Stew", seen.id);
  const publish = () => t.admin("POST", `${items}/${seen.id}/publish`, { actor });
  await expect(publish()).rejects.toMatchObject({ message: /nobody tasted this recipe/ });
  await taste(await save("Stew", seen.id));
  expect(await publish()).toMatchObject({ status: "published" });
});
