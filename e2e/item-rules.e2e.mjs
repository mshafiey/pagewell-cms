import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { getItem, saveItemDraft } from "../packages/plugin-sdk/dist/index.js";
import { BaseRevisionSchema } from "../packages/schemas/dist/index.js";
import { startSite } from "./site.mjs";

// The rules an app gives its content type hold on the generic screens too (ADR 0080).

const recipes = definePlugin({
  id: "recipes",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Recipes", what: "Recipes.", adds: "a recipe list.", icon: "grid" },
  permissions: [{ permission: "recipes:publish", roles: ["owner"] }],
  setup(ctx) {
    const permission = "recipes:publish";
    const type = ctx.contentTypes.register({
      name: "recipe",
      label: "Recipes",
      fields: { safeParse: (data) => ({ success: true, data }) },
      edit: permission,
      publish: permission,
      serverFields: ["tastedBy"],
      checkPublish: ({ item }) => (item.data.tastedBy ? [] : ["nobody tasted this recipe"]),
    });
    const fields = [{ key: "title", label: "Title", kind: "text" }];
    ctx.screens.add({ name: "recipes", label: "Recipes", type, fields });
    ctx.routes.admin({
      method: "POST",
      path: "/recipes/:id/taste",
      permission,
      input: BaseRevisionSchema.required(),
      async handler({ input, params, deps, actor }) {
        const { id, locale, slug, data } = await getItem(deps, actor, type, params.id);
        const draft = { id, locale, slug, data, baseRevision: input.baseRevision };
        return saveItemDraft(deps, actor, type, draft, { tastedBy: "Cook" });
      },
    });
  },
});

const ITEMS = "plugins/recipes/screens/recipes/items";
let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([recipes]) });
  await env.signedInSite();
  await env.api("PUT", "plugins/recipes", { on: true });
});
after(() => env?.close());

test("the admin shows why an item cannot go live, and a save keeps what only the app writes", async () => {
  const { page } = env;
  const button = (name) => page.getByRole("button", { name, exact: true });
  const data = { title: "Soup", tastedBy: "Forged" };
  const { id, updatedAt } = await env.api("POST", ITEMS, { locale: "en", slug: "soup", data });
  const open = () => page.goto(`${env.origin}/admin/apps/recipes/recipes/${id}`);
  await open();
  await button("Make live").click();
  await page.getByRole("alert").getByText("nobody tasted this recipe").waitFor();
  assert.equal((await env.api("GET", `${ITEMS}/${id}`)).status, "draft");

  await env.api("POST", `plugins/recipes/recipes/${id}/taste`, { baseRevision: updatedAt });
  await open();
  await page.getByLabel("Title").fill("Tomato soup");
  await button("Save draft").click();
  await page.getByText("Saved as a draft.").waitFor();
  await button("Make live").click();
  await page.getByText("It is live.").waitFor();
  const item = await env.api("GET", `${ITEMS}/${id}`);
  assert.deepEqual(item.data, { title: "Tomato soup", tastedBy: "Cook" });
});
