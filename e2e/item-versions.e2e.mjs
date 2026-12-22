import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { startSite } from "./site.mjs";

const recipes = definePlugin({
  id: "recipes",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Recipes", what: "Recipes.", adds: "a recipe list.", icon: "help" },
  permissions: [{ permission: "recipes:publish", roles: ["owner"] }],
  setup(ctx) {
    const rights = { edit: "recipes:publish", publish: "recipes:publish" };
    const anything = { safeParse: (data) => ({ success: true, data }) };
    const type = ctx.contentTypes.register({ name: "recipe", label: "Recipes", fields: anything, ...rights });
    ctx.screens.add({
      name: "recipes",
      label: "Recipes",
      type,
      fields: [{ key: "name", label: "Recipe", kind: "text" }],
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

const field = () => env.page.getByLabel("Recipe", { exact: true });
const button = (name) => env.page.getByRole("button", { name, exact: true });
const save = (slug, name, id) => env.api("POST", ITEMS, { id, locale: "en", slug, data: { name } });
const read = (id) => env.api("GET", `${ITEMS}/${id}`);

/** An item saved as "Old", then as "New", open in the editor with its older versions. */
async function openChanged(slug) {
  const { id } = await save(slug, "Old");
  await save(slug, "New", id);
  await env.page.goto(`${env.origin}/admin/apps/recipes/recipes/${id}`);
  await env.page.getByText("Older versions").click();
  await button("Bring back").first().waitFor();
  return id;
}

test("an older version comes back as the draft, and so does the newer one", async () => {
  const { page } = env;
  const id = await openChanged("versions");
  await env.api("POST", `${ITEMS}/${id}/publish`);
  await page.reload();
  await page.getByText("Older versions").click();
  await button("Bring back").first().click();
  await page.getByText("The older version is back, as a draft.").waitFor();
  assert.equal(await field().inputValue(), "Old");
  await page.getByText("Live, with changes not live yet").waitFor();

  await button("Bring back").nth(1).waitFor();
  await button("Bring back").first().click();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("pw-screen-edit input")].some((i) => i.value === "New"),
  );
  assert.equal((await read(id)).status, "published", "the draft is the live copy again");
});

test("bringing back asks first about unsaved words, and the form waits for the answer", async () => {
  const { page } = env;
  const id = await openChanged("unsaved");
  await field().fill("Not saved");
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Bring back").first().click();
  assert.equal(await field().inputValue(), "Not saved");
  assert.equal((await read(id)).data.name, "New");

  const waits = () => page.locator("pw-screen-edit form").evaluate((form) => form.inert);
  let waited = false;
  await page.route("**/revisions/*/restore", async (route) => {
    waited = await waits();
    await route.continue();
  });
  page.once("dialog", (dialog) => dialog.accept());
  await button("Bring back").first().click();
  await page.getByText("The older version is back, as a draft.").waitFor();
  assert.equal(waited, true);
  assert.equal(await waits(), false);
  assert.equal(await field().inputValue(), "Old");
  // Nothing is unsaved now: leaving does not ask.
  await page.getByRole("link", { name: "← Recipes" }).click();
  await page.getByRole("link", { name: "Add new" }).waitFor();
  await page.unroute("**/revisions/*/restore");
});

test("an older version never replaces somebody else's newer save", async () => {
  const id = await openChanged("overtaken");
  await save("overtaken", "Theirs", id);
  await button("Bring back").first().click();
  await env.page.getByRole("alert").getByText("The item changed.").waitFor();
  assert.equal((await read(id)).data.name, "Theirs");
});
