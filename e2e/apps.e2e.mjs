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
  await link("Skip for now").click();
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

test("the owner sets up an empty site with a sample on Home, loads the other one and stops it", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await link("Set up my website").click();
  await page.getByLabel("Site name").fill("Sample first");
  await button("Continue").click();
  await page.getByRole("radio", { name: /Blog or personal/ }).click();
  await button("Continue").click();
  await page.getByRole("switch", { name: /Start with a sample website/ }).click();
  await button("Go to my site").click();
  await page.getByText("Visitors see the sample “Personal blog”.").waitFor();
  assert.notEqual((await env.api("GET", "posts")).items.length, 0);

  await button("Load “Company”").click();
  await page.getByText("This removes all content on the site,").waitFor();
  await button("Yes, load the sample").click();
  await page.getByText("Visitors see the sample “Company”.").waitFor();

  await button("Stop the sample").click();
  await page.getByText("go back to the standard ones").waitFor();
  await button("Cancel").click();
  assert.equal((await env.api("GET", "sandbox")).preset, "company", "not stopped before the confirmation");
  await button("Stop the sample").click();
  await button("Yes, stop the sample").click();
  await status("The sample is gone and the site is empty.");
  assert.equal((await env.api("GET", "posts")).items.length, 0);
  await link("Set up my website").click();
  await page.waitForFunction(() => document.querySelector("input")?.value === "Sample first");
  await link("Skip for now").click();
});

test("a sample stopped in another tab: the refusal shows, and so does the site as it is now", async () => {
  const { page } = env;
  await env.api("POST", "sandbox/start", { preset: "personal" });
  await page.goto(`${env.origin}/admin/`);
  await button("Stop the sample").click();
  await env.api("POST", "sandbox/stop");
  await button("Yes, stop the sample").click();
  await page.getByRole("alert").getByText("No sample site is on").waitFor();
  await link("Set up my website").waitFor();
});

test("an editor sees neither the Apps link nor the setup", async () => {
  const { page } = env;
  const me = await env.api("GET", "auth/me");
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...me, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await link("Approvals").waitFor();
  assert.equal(await link("Apps").count(), 0);
  assert.equal(await page.getByText("Set up your website").count(), 0);
});

test("a site with its own content is not offered the setup", async () => {
  const { page } = env;
  await page.unrouteAll();
  await env.api("POST", "site-setup", { name: "E2E site", locales: ["en"], type: "blog", samples: false });
  const loaded = page.waitForResponse("**/api/admin/sandbox");
  await page.goto(`${env.origin}/admin/`);
  assert.equal((await (await loaded).json()).canStart, false);
  assert.equal(await page.getByText("Set up your website").count(), 0);
});
