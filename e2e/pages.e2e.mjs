import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createDeps, proposePostChange } from "../packages/core/dist/index.js";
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
