import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { userRoles } from "../packages/core/dist/db/index.js";
import { createDeps } from "../packages/core/dist/index.js";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const blank = (locale, title, slug) => ({ locale, title, slug, blocks: [] });

/** A page made through the admin API, then moved to `status`. */
async function makePage(slug, status, note) {
  const translations = [blank("en", `Page ${slug}`, slug), blank("fa", `صفحه ${slug}`, slug)];
  const { id } = await env.api("POST", "pages", { translations });
  if (status !== "draft") await env.api("POST", `pages/${id}/transition`, { to: status, note });
  return id;
}

test("the pages list opens a page; a saved edit stays a draft until it is made live", async () => {
  const { page } = env;
  const id = await makePage("story", "published");
  await page.goto(`${env.origin}/admin/pages`);
  await page.getByRole("link", { name: "Page story" }).click();
  await page.getByRole("heading", { name: "Edit page" }).waitFor();

  const english = page.getByRole("group", { name: "English" });
  const persian = page.getByRole("group", { name: "Persian" });
  assert.equal(await persian.getAttribute("lang"), "fa");
  await english.getByLabel("Title").fill("Our story");
  await persian.getByLabel("Title").fill("داستان ما");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Saved as a draft.").waitFor();
  const live = await env.api("GET", `pages/${id}`);
  assert.equal(live.translations.find((t) => t.locale === "en").title, "Page story", "not live yet");

  await page.getByRole("button", { name: "Make changes live" }).click();
  await page.getByText("The changes are live.").waitFor();
  const applied = await env.api("GET", `pages/${id}`);
  const titles = Object.fromEntries(applied.translations.map((t) => [t.locale, t.title]));
  assert.deepEqual(titles, { en: "Our story", fa: "داستان ما" });

  await english.getByLabel("Title").fill("Our long story");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Saved as a draft.").waitFor();
  assert.equal(await page.getByRole("button", { name: "Make this the home page" }).isDisabled(), true);
  await page.getByRole("button", { name: "Make changes live" }).click();
  await page.getByText("The changes are live.").waitFor();
});

const homeTitle = async () => {
  const { items } = await env.api("GET", "pages?status=published");
  return items.find((p) => p.isHome)?.translations[0].title;
};

test("a live page becomes the home page, and the screen names the page it replaces", async () => {
  const { page } = env;
  const welcome = await makePage("welcome", "published");
  await env.api("POST", `pages/${welcome}/home`);
  const id = await makePage("shop", "published");
  await page.goto(`${env.origin}/admin/pages/${id}`);
  await page.getByText("The home page is now “Page welcome”.").waitFor();
  await page.getByRole("button", { name: "Make this the home page" }).click();
  await page.getByText("This is the home page: visitors see it first.").waitFor();
  assert.equal(await homeTitle(), "Page shop");
  assert.equal((await env.api("GET", `pages/${welcome}`)).status, "published");

  await page.getByRole("group", { name: "English" }).getByLabel("Title").fill("Our shop");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Saved as a draft.").waitFor();
  await page.getByRole("link", { name: "← Pages" }).click();
  await page.getByRole("row", { name: "Page shop Live home page" }).waitFor();
});

/** Gives the signed-in person another role, as the server sees it. */
const setRole = (roleId) => createDeps(env.site.platform, "e2e").db.update(userRoles).set({ roleId });

test("an editor reads why a page with waiting changes keeps its state, and what to do", async () => {
  const { page } = env;
  const id = await makePage("news", "published");
  const makeHome = page.getByRole("button", { name: "Make this the home page" });
  await setRole("editor");
  try {
    await page.goto(`${env.origin}/admin/pages/${id}`);
    await page.getByRole("group", { name: "English" }).getByLabel("Title").fill("Newer");
    await page.getByRole("button", { name: "Save draft" }).click();
    await page.getByText("An owner or admin can make them live").waitFor();
    assert.equal(await makeHome.isDisabled(), true);
    assert.equal(await button("Take offline").isDisabled(), true);
    assert.equal(await page.getByRole("button", { name: "Make changes live" }).count(), 0);

    await env.api("POST", "site-draft/throw-away", { key: `page:${id}` });
    await page.goto(`${env.origin}/admin/pages/${id}`);
    await makeHome.click();
    await page.getByText("This is the home page: visitors see it first.").waitFor();
  } finally {
    await setRole("owner");
  }
});

const openPage = (id) => env.page.goto(`${env.origin}/admin/pages/${id}`);
const button = (name) => env.page.getByRole("button", { name, exact: true });

test("a live page is taken offline, goes to the trash, comes back and is published again", async () => {
  const { page } = env;
  await env.useStarterTheme();
  const id = await makePage("summer", "published");
  const visit = async () => (await page.request.get(`${env.origin}/en/summer/`)).status();
  assert.equal(await visit(), 200);
  await openPage(id);
  await button("Take offline").click();
  await page.getByRole("heading", { name: "State: Draft" }).waitFor();
  assert.equal(await visit(), 404);

  await button("Move to trash").click();
  await button("Put back: Page summer").click();
  await page.getByText("Put back: Page summer").waitFor();
  assert.equal((await env.api("GET", `pages/${id}`)).trashedAt, null);

  await openPage(id);
  await button("Publish").click();
  await page.getByRole("heading", { name: "State: Live" }).waitFor();
  assert.equal(await visit(), 200);
});

test("deleting a page for good asks first", async () => {
  const { page } = env;
  const id = await makePage("winter", "draft");
  await env.api("POST", `pages/${id}/trash`);
  await page.goto(`${env.origin}/admin/pages`);
  await page.getByRole("link", { name: "Trash" }).click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Delete for good: Page winter").click();
  await env.api("GET", `pages/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await button("Delete for good: Page winter").click();
  await page.getByText("Deleted for good: Page winter").waitFor();
  await assert.rejects(env.api("GET", `pages/${id}`), /404/);
});

test("the home page and a page with changes that are not live yet cannot be taken offline", async () => {
  const { page } = env;
  const id = await makePage("base", "published");
  await env.api("POST", `pages/${id}/home`);
  await openPage(id);
  await page.getByText("Choose another home page before you take it offline.").waitFor();
  assert.equal(await button("Take offline").isDisabled(), true);

  await openPage(await makePage("busy", "published"));
  await page.getByRole("group", { name: "English" }).getByLabel("Title").fill("Busier");
  await button("Save draft").click();
  await page.getByText("Changes of this page are not live yet.").waitFor();
  assert.equal(await button("Take offline").isDisabled(), true);
  await button("Make changes live").click();
  await page.getByText("The changes are live.").waitFor();
  await button("Take offline").click();
  await page.getByText("It is offline.").waitFor();
});

test("words that are not saved are lost only after a yes", async () => {
  const { page } = env;
  const id = await makePage("words", "published");
  await openPage(id);
  const title = page.getByRole("group", { name: "English" }).getByLabel("Title");
  await title.fill("Typed");
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Take offline").click();
  assert.equal(await title.inputValue(), "Typed");
  assert.equal((await env.api("GET", `pages/${id}`)).status, "published");
});
