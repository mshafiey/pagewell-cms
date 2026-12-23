import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createDeps, proposePostChange, updatePage } from "../packages/core/dist/index.js";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const approve = () => button("Approve and publish").click();
const status = async (kind, id) => (await env.api("GET", `${kind}s/${id}`)).status;
const blank = (locale, title, slug) => ({ locale, title, slug, blocks: [] });
const aiOf = async () => {
  const { userId } = await env.api("GET", "auth/me");
  return { type: "ai", userId, role: "owner", clientId: "e2e" };
};

async function sendPage(slug, input = {}, translations = [blank("en", `Page ${slug}`, slug)]) {
  const { id } = await env.api("POST", "pages", { translations });
  await env.api("POST", `pages/${id}/transition`, {
    to: "in_review",
    note: `Please check ${slug}`,
    ...input,
  });
  return id;
}
async function sendPost(title, slug) {
  const translations = [{ locale: "en", title, slug, body: { type: "doc", content: [] } }];
  const { id } = await env.api("POST", "posts", { translations });
  await env.api("POST", `posts/${id}/transition`, { to: "in_review", note: "Please look" });
  return { id, translations };
}
/** Opens one waiting item, as the AI's link does, and waits until its changes are read. */
async function review(type, id, title) {
  await env.page.goto(`${env.origin}/admin/approvals/review?item=${type}:${id}`);
  await env.page.getByRole("heading", { name: title, exact: true }).waitFor();
  await env.page.locator('[data-locale="en"]').waitFor();
}
const homeTitle = async () => {
  const { items } = await env.api("GET", "pages?status=published");
  return items.find((p) => p.isHome)?.translations[0].title;
};

test("the owner goes from the list to one item, approves it, sends the next one back and is done", async () => {
  const { page } = env;
  const team = await sendPage("team");
  const { id: offer } = await sendPost("Offer one", "offer-one");
  await page.goto(`${env.origin}/admin/approvals`);
  await page.getByText("Please check team").waitFor();
  assert.equal(await button("Approve and publish").count(), 0, "not before it is read");
  await page.getByRole("link", { name: /Page team/ }).click();
  await page.locator('[data-locale="en"]').getByText("Page team").waitFor();
  await approve();
  await page
    .getByText(/All done|1 of|2 of/)
    .first()
    .waitFor();
  assert.equal(await status("page", team), "published");

  await review("post", offer, "Offer one");
  assert.equal(await button("Send back with my note").isDisabled(), true, "not without a reason");
  await page.getByLabel(/Something to change/).fill("Add the price");
  await button("Send back with my note").click();
  await page.getByText("Nothing else waits for you.").waitFor();
  const post = await env.api("GET", `posts/${offer}`);
  assert.deepEqual([post.status, post.reviewNote?.text], ["draft", "Add the price"]);
});

test("words saved after they were read are not approved unseen", async () => {
  const { page } = env;
  const { id, translations } = await sendPost("Offer", "offer");
  await review("post", id, "Offer");
  await env.api("PUT", `posts/${id}`, { translations: [{ ...translations[0], summary: "Half price" }] });
  await approve();
  await page.getByRole("alert").getByText("it was changed meanwhile").waitFor();
  assert.equal(await status("post", id), "in_review");
  await page.getByText("Half price").waitFor();
  await approve();
  await page.getByText("You approved 1.").waitFor();
  assert.equal(await status("post", id), "published");
});

test("a page asked to be the home page becomes it with the tick, and only goes live without it", async () => {
  const { page } = env;
  await review("page", await sendPage("front", { makeHome: true }), "Page front");
  const tick = page.getByRole("checkbox", { name: "Make this the home page" });
  assert.equal(await tick.isChecked(), true);
  await approve();
  await page.getByText("You approved 1.").waitFor();
  assert.equal(await homeTitle(), "Page front");

  await review("page", await sendPage("other", { makeHome: true }), "Page other");
  await page.getByText("Make this the home page").click();
  assert.equal(await tick.isChecked(), false);
  await approve();
  await page.getByText("You approved 1.").waitFor();
  assert.equal(await homeTitle(), "Page front");
});

test("a page that went live but did not become the home page says so", async () => {
  const { page } = env;
  await review("page", await sendPage("almost", { makeHome: true }), "Page almost");
  await page.route("**/pages/*/home", (route) => route.fulfill({ status: 500, json: {} }));
  await approve();
  await page.getByText("It is published, but it could not be made the home page.").waitFor();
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
  const id = await sendPage("visit", {}, words("Come and see us"));
  await review("page", id, "Page visit");
  await button("See the page").click();
  const frame = page.frameLocator("iframe");
  await frame.getByRole("heading", { name: "Come and see us" }).waitFor();
  await page.getByLabel("Language of the preview").selectOption({ label: "Persian" });
  await frame.getByRole("heading", { name: "خوش آمدید" }).waitFor();
  assert.equal(await frame.locator("html").getAttribute("dir"), "rtl");

  const deps = createDeps(env.site.platform, "e2e");
  await updatePage(deps, await aiOf(), id, { translations: words("Closed today") });
  await page.getByLabel("Language of the preview").selectOption({ label: "English" });
  await page.getByText("The page was changed meanwhile.").waitFor();
  assert.equal(await page.locator("iframe").count(), 0);
});

test("the owner reads what the AI changes in a live post before it can be approved", async () => {
  const { page } = env;
  const translations = [{ locale: "en", title: "Hours", slug: "hours", body: { type: "doc", content: [] } }];
  const { id } = await env.api("POST", "posts", { translations });
  await env.api("POST", `posts/${id}/transition`, { to: "published" });
  await proposePostChange(createDeps(env.site.platform, "e2e"), await aiOf(), {
    ...{ id, note: "New hours" },
    change: { translations: [{ ...translations[0], summary: "Open till nine" }] },
  });
  await page.goto(`${env.origin}/admin/approvals`);
  await page.getByRole("link", { name: /Hours/ }).click();
  await page.getByText("Open till nine").waitFor();
  await approve();
  await page
    .getByText(/You approved 1|waiting for your OK/)
    .first()
    .waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).translations[0].summary, "Open till nine");
});

test("changes that did not load can be skipped, not answered", async () => {
  const { page } = env;
  const { id } = await sendPost("Unread", "unread");
  await page.route("**/approvals/post/*/changes", (route) => route.abort());
  await page.goto(`${env.origin}/admin/approvals/review?item=post:${id}`);
  await page.getByText("Could not load what changed.").waitFor();
  await page.getByLabel(/Something to change/).fill("A note");
  assert.equal(await button("Approve and publish").isDisabled(), true);
  assert.equal(await button("Send back with my note").isDisabled(), true);
  assert.equal(await button("Skip").isEnabled(), true);
  await page.unroute("**/approvals/post/*/changes");
  assert.equal(await status("post", id), "in_review");
});
