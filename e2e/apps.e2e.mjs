import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry } from "../packages/core/dist/plugins/index.js";
import { analytics } from "../plugins/analytics/dist/index.js";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([analytics]) });
  await env.signedInOwner();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const link = (name) => env.page.getByRole("link", { name, exact: true });
const status = (text) => env.page.getByRole("status").getByText(text).waitFor();
const appState = async () => (await env.api("GET", "plugins")).items[0].status;

test("the owner turns an app on and off, and the menu follows at once", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await link("Apps").click();
  await page.getByText("See how many people visit your site").waitFor();
  assert.equal(await link("Visitor numbers settings").count(), 0);

  await button("Turn on").click();
  await status("Visitor numbers is on.");
  await link("Visitor numbers settings").waitFor();
  assert.equal(await appState(), "on");

  await button("Turn off").click();
  await page.getByText("Nothing is deleted.").waitFor();
  await button("Cancel").click();
  assert.equal(await appState(), "on", "not changed before the confirmation");
  await button("Turn off").click();
  await button("Yes, turn it off").click();
  await status("Visitor numbers is off.");
  await link("Visitor numbers settings").waitFor({ state: "detached" });
  assert.equal(await appState(), "off");
});

test("the owner starts a sample site on Home, loads the other one and stops it", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await button("Start “Personal blog”").click();
  await page.getByText("Visitors see the sample “Personal blog”.").waitFor();
  assert.notEqual((await env.api("GET", "posts")).items.length, 0);

  await button("Load “Company”").click();
  await button("Yes, remove it all and load “Company”").click();
  await page.getByText("Visitors see the sample “Company”.").waitFor();

  await button("Stop the sample").click();
  await page.getByText("This removes all content on the site,").waitFor();
  await button("Cancel").click();
  assert.equal((await env.api("GET", "sandbox")).preset, "company", "not stopped before the confirmation");
  await button("Stop the sample").click();
  await button("Yes, remove it all").click();
  await status("The sample is gone and the site is empty.");
  assert.equal((await env.api("GET", "posts")).items.length, 0);
  await button("Start “Company”").waitFor();
});

test("an editor sees neither the Apps link nor the sample site", async () => {
  const { page } = env;
  const me = await env.api("GET", "auth/me");
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...me, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await link("Approvals").waitFor();
  assert.equal(await link("Apps").count(), 0);
  assert.equal(await page.getByText("Try a sample site").count(), 0);
});

test("a site with its own content shows no sample site", async () => {
  const { page } = env;
  await page.unrouteAll();
  await env.api("POST", "site-setup", { name: "E2E site", locales: ["en"], type: "blog", samples: false });
  const loaded = page.waitForResponse("**/api/admin/sandbox");
  await page.goto(`${env.origin}/admin/`);
  assert.equal((await (await loaded).json()).canStart, false);
  assert.equal(await page.getByText("Try a sample site").count(), 0);
});
