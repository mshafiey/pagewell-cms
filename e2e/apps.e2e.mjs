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

  const app = page.getByRole("switch", { name: "Visitor numbers" });
  await app.click();
  await page.getByText("1 of 1 is on.").waitFor();
  await link("Visitor numbers settings").waitFor();
  assert.equal(await appState(), "on");

  await app.click();
  await page.getByText("Nothing is deleted.").waitFor();
  await button("Keep it on").click();
  await page.getByText("1 of 1 is on.").waitFor();
  assert.equal(await appState(), "on", "not changed before the confirmation");
  await app.click();
  await button("Turn off").click();
  await link("Visitor numbers settings").waitFor({ state: "detached" });
  assert.equal(await appState(), "off");
});

test("Connections turns the statistics on with the site's id, and refuses a wrong one", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/settings/connections`);
  await page.getByLabel("Service").selectOption("ga4");
  await page.getByLabel("Measurement ID").fill("nonsense");
  await button("Save statistics").click();
  await page.getByText("Invalid measurement id").waitFor();
  await page.getByLabel("Measurement ID").fill("G-ABC123XYZ9");
  await button("Save statistics").click();
  await status("Saved. Visitors see it right away.");
  assert.equal(await appState(), "on");
  const { values } = await env.api("GET", "plugins/analytics/settings");
  assert.deepEqual([values.provider, values.measurementId], ["ga4", "G-ABC123XYZ9"]);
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
  const banner = page.getByRole("region", { name: /^Sandbox: sample content/ });
  await banner.getByText("(Personal)").waitFor();
  assert.notEqual((await env.api("GET", "posts")).items.length, 0);

  await link("Posts").click();
  await banner.waitFor();
  await button("Switch template").click();
  await button("Company").click();
  await page.getByText("All content on the site is deleted").waitFor();
  await page.getByRole("dialog").getByRole("button", { name: "Switch" }).click();
  await banner.getByText("(Company)").waitFor();

  await button("Turn off").click();
  await button("Cancel").click();
  assert.equal((await env.api("GET", "sandbox")).preset, "company", "not stopped before the confirmation");
  await button("Turn off").click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await banner.waitFor({ state: "detached" });
  assert.equal((await env.api("GET", "posts")).items.length, 0);
  await link("Your site").click();
  await link("Set up my website").click();
  await page.waitForFunction(() => document.querySelector("input")?.value === "Sample first");
  await link("Skip for now").click();
});

test("an empty site gets a sample from the card, and a refusal shows with the site as it is now", async () => {
  const { page } = env;
  await page.getByRole("heading", { name: "Try a sample site" }).waitFor();
  await button("Personal").click();
  await page.getByText("Sandbox: sample content").waitFor();
  await page.getByRole("heading", { name: "Try a sample site" }).waitFor({ state: "detached" });
  await env.api("POST", "sandbox/stop");
  await button("Turn off").click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn off" }).click();
  await page.getByRole("heading", { name: "Try a sample site" }).waitFor();
  await page.getByRole("alert").getByText("No sample site is on").waitFor();
});

test("an editor sees neither the Apps link nor the setup", async () => {
  const { page } = env;
  const me = await env.api("GET", "auth/me");
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...me, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await link("Approvals").waitFor();
  assert.equal(await link("Apps").count(), 0);
  assert.equal(await page.getByText("Try a sample site").count(), 0);
});

test("a site with its own content is not offered the setup", async () => {
  const { page } = env;
  await page.unrouteAll();
  await env.api("POST", "site-setup", { name: "E2E site", locales: ["en"], type: "blog", samples: false });
  const loaded = page.waitForResponse("**/api/admin/sandbox");
  await page.goto(`${env.origin}/admin/`);
  assert.equal((await (await loaded).json()).canStart, false);
  assert.equal(await page.getByText("Try a sample site").count(), 0);
});
