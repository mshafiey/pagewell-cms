import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createDeps, submitContact, submitNewsletter } from "../packages/core/dist/index.js";
import { startSite } from "./site.mjs";

const TEXT = "<img src=x onerror=alert(1)>\nSee https://example.com/prices";
const visitor = { captchaToken: "t", email: "visitor@example.com" };

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  const deps = createDeps(env.site.platform, "e2e");
  const sender = { ip: "198.51.100.7" };
  await submitContact(deps, { ...visitor, name: "First Visitor", message: TEXT, locale: "en" }, sender);
  await submitContact(deps, { ...visitor, name: "بازدیدکننده", message: "سلام", locale: "fa" }, sender);
  await submitNewsletter(deps, { ...visitor, email: "reader@example.com", locale: "en" }, sender);
});
after(() => env?.close());

const menu = (name) => env.page.getByRole("navigation").getByRole("link", { name, exact: true });
const list = async (query) => (await env.api("GET", `messages?${query}`)).items;

test("a contact message is read as plain text and marked done, and the menu counts the new ones", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await menu("Messages 3 new").click();
  const message = page.getByRole("listitem").filter({ hasText: "First Visitor" });
  await message.getByText("<img src=x onerror=alert(1)>").waitFor();
  assert.equal(await message.locator("img").count(), 0);
  const links = await message.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  assert.deepEqual(links, ["mailto:visitor@example.com"], "the address in the visitor's text is no link");

  await message.getByRole("button", { name: /done/i }).click();
  await menu("Messages 2 new").waitFor();
  await message.waitFor({ state: "detached" });
});

test("a message is deleted only after a yes", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/messages`);
  const message = page.getByRole("listitem").filter({ hasText: "بازدیدکننده" });
  const dialog = page.getByRole("dialog");
  await message.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: "Cancel" }).click();
  assert.equal((await list("kind=contact&status=new")).length, 1);
  await message.getByRole("button", { name: "Delete" }).click();
  await dialog.getByRole("button", { name: /^Delete/ }).click();
  await message.waitFor({ state: "detached" });
  assert.deepEqual(await list("kind=contact&status=new"), []);
});

test("newsletter sign-ups are a list of their own", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/messages`);
  await page.getByText("Newsletter sign-ups", { exact: true }).last().click();
  await page.getByText("reader@example.com").waitFor();
});
