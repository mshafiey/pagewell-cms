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
    const note = {
      name: "note",
      label: "Notes",
      fields: type.fields,
      edit: type.edit,
      publish: type.publish,
    };
    ctx.screens.add({ name: "notes", label: "Notes", type: ctx.contentTypes.register(note), fields });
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

/** Holds the answers of matching requests until `release()`, so a test can act in between. */
async function hold(url, method) {
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await env.page.route(url, async (route) => {
    if (route.request().method() === method) await held;
    await route.continue();
  });
  return async () => {
    release();
    await env.page.waitForLoadState("networkidle");
    await env.page.unroute(url);
  };
}

/** Another address in the same screen, as the browser's Back button does. */
const go = (path) =>
  env.page.evaluate((url) => {
    history.pushState(null, "", url);
    dispatchEvent(new PopStateEvent("popstate"));
  }, `/admin/apps/faq/${path}`);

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

for (const [label, change] of [
  ["Address", () => env.page.getByLabel("Address").fill("typed-late")],
  ["Language", () => env.page.getByLabel("Language").selectOption({ index: 1 })],
  ["Question", () => env.page.getByLabel("Question").fill("Typed late")],
]) {
  test(`${label} changed while a save runs still waits to be saved`, async () => {
    const { page } = env;
    const { id } = await make(`late-${label.toLowerCase()}`, "First");
    await open(id);
    await page.getByLabel("Question").fill("Second");
    const release = await hold(`**/${ITEMS}`, "POST");
    await button("Save draft").click();
    await change();
    await release();
    await page.getByText("Saved as a draft.").waitFor();

    const asked = page.waitForEvent("dialog", { timeout: 5000 });
    const click = button("Move to trash").click();
    const dialog = await asked;
    assert.match(dialog.message(), /not saved/);
    await dialog.dismiss();
    await click;
    assert.equal((await env.api("GET", `${ITEMS}/${id}`)).data.question, "Second");
  });
}

test("leaving an item with unsaved words asks first", async () => {
  const { page } = env;
  const { id } = await make("leave", "Leave me?");
  await open(id);
  await page.getByLabel("Question").fill("Not saved");
  const asked = page.waitForEvent("dialog", { timeout: 5000 });
  const click = page.getByRole("link", { name: "← Questions" }).click();
  const dialog = await asked;
  assert.match(dialog.message(), /Leave without saving/);
  await dialog.dismiss();
  await click;
  assert.equal(await page.getByLabel("Question").inputValue(), "Not saved");

  const reload = page.waitForEvent("dialog", { timeout: 5000 });
  const reloaded = page.reload();
  const question = await reload;
  assert.equal(question.type(), "beforeunload");
  await question.accept();
  await reloaded;
});

test("a new item keeps the words typed while it is saved, and its address opens it", async () => {
  const { page } = env;
  await open("new");
  await page.getByLabel("Address").fill("fresh");
  await page.getByLabel("Question").fill("First words");
  const release = await hold(`**/${ITEMS}`, "POST");
  await button("Save draft").click();
  await page.getByLabel("Question").fill("More words");
  await release();
  await page.getByText("Saved as a draft.").waitFor();
  assert.equal(await page.getByLabel("Question").inputValue(), "More words");

  await button("Save draft").click();
  await page.getByText("Saved as a draft.").waitFor();
  await page.reload();
  await page.getByLabel("Question").waitFor();
  assert.equal(await page.getByLabel("Question").inputValue(), "More words");
});

test("a slow save of one item does not turn the next save to it", async () => {
  const { page } = env;
  const first = await make("slow-item", "One");
  const second = await make("next-item", "Two");
  await open(first.id);
  await page.getByLabel("Question").fill("One, changed");
  const release = await hold(`**/${ITEMS}`, "POST");
  await button("Save draft").click();
  page.once("dialog", (dialog) => dialog.accept());
  await go(`questions/${second.id}`);
  await page.waitForFunction(() => document.querySelector("[name=slug]")?.value === "next-item");
  await release();

  await page.getByLabel("Question").fill("Two, changed");
  await button("Save draft").click();
  await page.getByText("Saved as a draft.").waitFor();
  const question = async (id) => (await env.api("GET", `${ITEMS}/${id}`)).data.question;
  assert.equal(await question(first.id), "One, changed");
  assert.equal(await question(second.id), "Two, changed");
});

test("an item put back leaves the trash also when the list cannot be read again", async () => {
  const { page } = env;
  const { id } = await make("reload", "Reload fails");
  await env.api("POST", `${ITEMS}/${id}/trash`);
  await open("trash");
  await button("Put back: Reload fails").waitFor();
  await page.route("**/questions/trash", (route) =>
    route.request().resourceType() === "document" ? route.continue() : route.abort(),
  );
  await button("Put back: Reload fails").click();
  await page.getByText("Put back as a draft: Reload fails").waitFor();
  await page.getByText("Could not load the trash.").waitFor();
  assert.equal(await button("Put back: Reload fails").count(), 0);
  await page.unroute("**/questions/trash");
});

test("the trash of the next screen is not replaced by a late answer of the one before", async () => {
  const { page } = env;
  const { id } = await make("late-trash", "A question");
  await env.api("POST", `${ITEMS}/${id}/trash`);
  const notes = "plugins/faq/screens/notes/items";
  const note = await env.api("POST", notes, { locale: "en", slug: "note", data: { question: "A note" } });
  await env.api("POST", `${notes}/${note.id}/trash`);

  const release = await hold("**/plugins/faq/screens/questions/trash", "GET");
  const asked = page.waitForRequest("**/plugins/faq/screens/questions/trash");
  await open("trash");
  await asked;
  await go("notes/trash");
  await button("Put back: A note").waitFor();
  await release();
  assert.equal(await button("Put back: A note").count(), 1);
  assert.equal(await button("Put back: A question").count(), 0);
});

test("the list of the next screen is not replaced by a late answer of the one before", async () => {
  const { page } = env;
  await make("late-list", "A listed question");
  const notes = "plugins/faq/screens/notes/items";
  await env.api("POST", notes, { locale: "en", slug: "listed", data: { question: "A listed note" } });

  const release = await hold(`**/${ITEMS}`, "GET");
  const asked = page.waitForRequest(`**/${ITEMS}`);
  await page.goto(`${env.origin}/admin/apps/faq/questions`);
  await asked;
  await go("notes");
  await page.getByRole("link", { name: "A listed note" }).waitFor();
  await release();
  assert.equal(await page.getByRole("link", { name: "A listed note" }).count(), 1);
  assert.equal(await page.getByRole("link", { name: "A listed question" }).count(), 0);
});
