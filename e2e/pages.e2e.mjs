import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { userRoles } from "../packages/core/dist/db/index.js";
import { createDeps, proposePostChange, updatePage } from "../packages/core/dist/index.js";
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

test("approving a waiting page makes it live", async () => {
  const { page } = env;
  const id = await makePage("team", "in_review", "Please check the team page");
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Page team" });
  await card.getByText("Please check the team page").waitFor();
  assert.equal(await card.getByRole("button", { name: "Approve" }).count(), 0, "not before it is read");
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Approved: Page team").waitFor();
  assert.equal(await card.count(), 0);
  assert.equal((await env.api("GET", `pages/${id}`)).status, "published");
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
  await page.getByRole("row", { name: "Page shop Live, home page" }).waitFor();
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

    await page.goto(`${env.origin}/admin/edit`);
    const change = page.getByRole("listitem", { name: "Newer" });
    await change.getByRole("button", { name: "Throw away" }).click();
    await change.waitFor({ state: "detached" });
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

/** The card of a page the AI sent with the wish to make it the home page, its changes read. */
async function askedForHome(slug) {
  const id = await makePage(slug, "draft");
  await env.api("POST", `pages/${id}/transition`, { to: "in_review", note: "New front", makeHome: true });
  await env.page.goto(`${env.origin}/admin/approvals`);
  const card = env.page.getByRole("listitem", { name: `Page ${slug}` });
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByText("The home page is now").waitFor();
  return card;
}
const homeTick = (card) => card.getByRole("checkbox", { name: "Make this the home page" });

test("approving with the tick makes the page the home page", async () => {
  const card = await askedForHome("front");
  assert.equal(await homeTick(card).isChecked(), true);
  await card.getByRole("button", { name: "Approve" }).click();
  await env.page.getByText("Approved: Page front. It is the home page now.").waitFor();
  assert.equal(await homeTitle(), "Page front");
});

test("the owner unticks the home page, and the page only goes live", async () => {
  const card = await askedForHome("other");
  await homeTick(card).uncheck();
  await card.getByRole("button", { name: "Approve" }).click();
  await env.page.getByText("Approved: Page other").waitFor();
  assert.equal(await homeTitle(), "Page front");
});

test("a page that went live but did not become the home page says so", async () => {
  const { page } = env;
  const card = await askedForHome("almost");
  await page.route("**/pages/*/home", (route) => route.fulfill({ status: 500, json: {} }));
  await card.getByRole("button", { name: "Approve" }).click();
  await page.getByText("The page is live, but it is not the home page yet.").waitFor();
  assert.equal(await homeTitle(), "Page front");
  await page.unroute("**/pages/*/home");
});

test("the owner sees a waiting page as visitors will, and never a version other than the one to approve", async () => {
  const { page } = env;
  const block = (heading) => ({ id: "01JC00000000000000000000B1", type: "hero", data: { heading } });
  const words = (heading) => [
    { ...blank("en", "Page visit", "visit"), blocks: [block(heading)] },
    { ...blank("fa", "صفحه بازدید", "visit"), blocks: [block("خوش آمدید")] },
  ];
  const { id } = await env.api("POST", "pages", { translations: words("Come and see us") });
  await env.api("POST", `pages/${id}/transition`, { to: "in_review", note: "Please look" });
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Page visit" });
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByRole("button", { name: "See the page" }).click();
  const frame = card.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Come and see us" }).waitFor();
  await card.getByLabel("Language of the preview").selectOption({ label: "Persian" });
  await frame.getByRole("heading", { name: "خوش آمدید" }).waitFor();
  assert.equal(await frame.locator("html").getAttribute("dir"), "rtl");

  const { userId } = await env.api("GET", "auth/me");
  const ai = { type: "ai", userId, role: "owner", clientId: "e2e" };
  await updatePage(createDeps(env.site.platform, "e2e"), ai, id, { translations: words("Closed today") });
  await card.getByLabel("Language of the preview").selectOption({ label: "English" });
  await card.getByText("The page was changed meanwhile.").waitFor();
  assert.equal(await card.locator("iframe").count(), 0);
});

test("a waiting page with a chart shows each number beside its label", async () => {
  const { page } = env;
  const points = [
    { label: "May", values: [12] },
    { label: "June", values: [7.5] },
  ];
  const chart = { id: "01JC00000000000000000000C1", type: "chart", data: { heading: "Visits", points } };
  const translations = [{ ...blank("en", "Page numbers", "numbers"), blocks: [chart] }];
  const { id } = await env.api("POST", "pages", { translations });
  await env.api("POST", `pages/${id}/transition`, { to: "in_review", note: "Please check the numbers" });
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Page numbers" });
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByText("May: 12", { exact: true }).waitFor();
  await card.getByText("June: 7.5", { exact: true }).waitFor();
});

test("sending a waiting page back needs a reason and returns it to draft", async () => {
  const { page } = env;
  const id = await makePage("prices", "in_review");
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Page prices" });
  await card.getByRole("button", { name: "Send back" }).click();
  await page.getByRole("alert").waitFor();
  await card.getByLabel("Reason, if you send it back").fill("Add this year's prices");
  await card.getByRole("button", { name: "Send back" }).click();
  await page.getByText("Sent back: Page prices").waitFor();
  assert.equal((await env.api("GET", `pages/${id}`)).status, "draft");
});

test("the AI's link to a waiting item opens the approvals", async () => {
  const { page } = env;
  await makePage("linked", "in_review", "Please look");
  await page.goto(`${env.origin}/admin/approvals/review?item=page:any`);
  await page.getByRole("heading", { name: "Approvals" }).waitFor();
  await page.getByText("Page linked").waitFor();
});

test("words saved after they were read are not approved unseen", async () => {
  const { page } = env;
  const translations = [{ locale: "en", title: "Offer", slug: "offer", body: { type: "doc", content: [] } }];
  const { id } = await env.api("POST", "posts", { translations });
  await env.api("POST", `posts/${id}/transition`, { to: "in_review", note: "Please look" });
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Offer" });
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByRole("button", { name: "Approve" }).waitFor();
  await env.api("PUT", `posts/${id}`, { translations: [{ ...translations[0], summary: "Half price" }] });
  await card.getByRole("button", { name: "Approve" }).click();
  await page.getByRole("alert").waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).status, "in_review");

  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByText("Half price").waitFor();
  await card.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Approved: Offer").waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).status, "published");
});

test("the owner reads what the AI changes in a live post before it can be approved", async () => {
  const { page } = env;
  const translations = [{ locale: "en", title: "Hours", slug: "hours", body: { type: "doc", content: [] } }];
  const { id } = await env.api("POST", "posts", { translations });
  await env.api("POST", `posts/${id}/transition`, { to: "published" });
  const owner = await env.api("GET", "auth/me");
  await proposePostChange(
    createDeps(env.site.platform, "e2e"),
    { type: "ai", userId: owner.userId, role: "owner", clientId: "e2e" },
    { id, note: "New hours", change: { translations: [{ ...translations[0], summary: "Open till nine" }] } },
  );
  await page.goto(`${env.origin}/admin/approvals`);
  const card = page.getByRole("listitem", { name: "Hours" });
  await card.getByText("New hours").waitFor();
  assert.equal(await card.getByRole("button", { name: "Approve" }).count(), 0);
  await card.getByRole("button", { name: "See what changes" }).click();
  await card.getByText("Open till nine").waitFor();
  await card.getByRole("button", { name: "Approve" }).click();
  await page.getByText("Approved: Hours").waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).translations[0].summary, "Open till nine");
});
