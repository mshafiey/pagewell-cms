import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { formMessages } from "../packages/core/dist/db/index.js";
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

const button = (name) => env.page.getByRole("button", { name, exact: true });
const menu = (name) => env.page.getByRole("navigation").getByRole("link", { name, exact: true });
const list = async (query) => (await env.api("GET", `messages?${query}`)).items;

test("a contact message is read as plain text and marked done, and the menu counts the new ones", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await menu("Messages 3 new").click();
  await button("Contact messages (2 new)").waitFor();
  await button("First Visitor").click();
  const message = page.getByRole("region", { name: "Message" });
  await message.getByText("<img src=x onerror=alert(1)>").waitFor();
  assert.equal(await message.locator("img").count(), 0);
  const links = await message.getByRole("link").evaluateAll((all) => all.map((a) => a.getAttribute("href")));
  assert.deepEqual(links, ["mailto:visitor@example.com"], "the address in the visitor's text is no link");

  await button("Mark as Done").click();
  await menu("Messages 2 new").waitFor();
  assert.equal(await button("First Visitor").count(), 0, "it left the list of new ones");
  await button("Done").click();
  await button("First Visitor").waitFor();
});

test("a message is deleted for good only after a yes", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/messages`);
  await button("بازدیدکننده").click();
  page.once("dialog", (dialog) => dialog.dismiss());
  await button("Delete for good").click();
  assert.equal((await list("kind=contact&status=new")).length, 1);
  page.once("dialog", (dialog) => dialog.accept());
  await button("Delete for good").click();
  await page.getByText("Deleted for good.").waitFor();
  await page.getByText("Nothing here.").waitFor();
  assert.deepEqual(await list("kind=contact&status=new"), []);
});

test("newsletter sign-ups are a list of their own", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/messages`);
  await button("Newsletter sign-ups (1 new)").click();
  await page.getByText("it sends no newsletter").waitFor();
  await button("reader@example.com").waitFor();
});

test("with more messages than one list holds, marking and deleting bring up the older ones", async () => {
  const { page } = env;
  const { db } = createDeps(env.site.platform, "e2e");
  // "Guest 1" is the oldest of 202; the server sends the newest 200.
  for (let i = 1; i <= 202; i++) {
    const createdAt = new Date(Date.UTC(2026, 0, 1, 0, 0, i)).toISOString();
    const id = `01J${String(i).padStart(23, "0")}`;
    const row = { id, name: `Guest ${i}`, email: "guest@example.com", message: "Hi", locale: "en" };
    await db.insert(formMessages).values({ ...row, ipHash: "x", createdAt });
  }
  await page.goto(`${env.origin}/admin/messages`);
  await page.getByText("This list shows the newest 200 at most.").waitFor();
  assert.equal(await button("Guest 2").count(), 0);

  await button("Guest 202").click();
  await button("Mark as Done").click();
  await button("Guest 2").waitFor();
  await button("Mark as New").waitFor();
  assert.equal(await button("Guest 1").count(), 0);

  await button("Guest 201").click();
  page.once("dialog", (dialog) => dialog.accept());
  await button("Delete for good").click();
  await button("Guest 1").waitFor();
  await page.getByText("Deleted for good.").waitFor();
});
