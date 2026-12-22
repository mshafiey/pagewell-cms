import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { startSite } from "./site.mjs";

const faq = definePlugin({
  id: "faq",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: { name: "Questions", what: "Questions and answers.", adds: "a questions list.", icon: "help" },
  permissions: [{ permission: "faq:publish", roles: ["owner"] }],
  setup(ctx) {
    const type = ctx.contentTypes.register({
      name: "question",
      label: "Questions",
      fields: { safeParse: (data) => ({ success: true, data }) },
      edit: "faq:publish",
      publish: "faq:publish",
    });
    const fields = [{ key: "question", label: "Question", kind: "text" }];
    ctx.screens.add({ name: "questions", label: "Questions", type, fields });
  },
});

const ITEMS = "plugins/faq/screens/questions/items";
let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([faq]) });
  await env.signedInSite();
  await env.api("PUT", "plugins/faq", { on: true });
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const make = (slug, question) => env.api("POST", ITEMS, { locale: "en", slug, data: { question } });
const open = (id) => env.page.goto(`${env.origin}/admin/apps/faq/questions/${id}`);

test("an item goes to the trash and comes back; unsaved words are asked about first", async () => {
  const { page } = env;
  const { id } = await make("open", "When are you open?");
  await open(id);
  await page.getByLabel("Question").fill("Not saved");
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Move to trash").click();
  assert.equal((await env.api("GET", ITEMS)).items.length, 1, "still there after a no");
  page.once("dialog", (dialog) => dialog.accept());
  await button("Move to trash").click();

  await button("Put back: When are you open?").click();
  await page.getByText("Put back as a draft: When are you open?").waitFor();
  await page.getByText("The trash is empty.").waitFor();
  assert.equal((await env.api("GET", `${ITEMS}/${id}`)).status, "draft");
});

test("a live item has no trash button until it is off the site", async () => {
  const { id } = await make("live", "Do you deliver?");
  await env.api("POST", `${ITEMS}/${id}/publish`);
  await open(id);
  await button("Take off the site").waitFor();
  assert.equal(await button("Move to trash").count(), 0);
  await button("Take off the site").click();
  await button("Move to trash").waitFor();
});

test("deleting an item for good asks first", async () => {
  const { page } = env;
  const { id } = await make("gone", "Old question");
  await env.api("POST", `${ITEMS}/${id}/trash`);
  await page.goto(`${env.origin}/admin/apps/faq/questions`);
  await page.getByRole("link", { name: "Trash", exact: true }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Delete for good: Old question").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Delete for good: Old question").click();
  await page.getByText("Deleted for good: Old question").waitFor();
  await assert.rejects(env.api("POST", `${ITEMS}/${id}/restore`), /404/);
});
