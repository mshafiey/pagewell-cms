import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });

test("a new owner names the site and picks its languages, and visitors get it", async () => {
  const { page } = env;
  await page.goto(await env.setupLink());
  await page.getByLabel("Username").fill(OWNER.username);
  await page.getByLabel("Your name").fill(OWNER.displayName);
  await page.getByLabel("Password").fill(OWNER.password);
  await button("Create the owner account").click();
  await button("I saved them, continue").click();

  await page.getByRole("heading", { name: "Welcome! Let's set up your site." }).waitFor();
  assert.equal(await button("Continue").isDisabled(), true, "not without a name");
  await page.getByLabel("Site name").fill("Example Works");
  await button("فارسی").click();
  await button("English").click();
  await button("English").click();
  await button("Continue").click();
  await page.getByRole("radio", { name: /Company/ }).click();
  await button("Continue").click();
  await page.getByText("Home · Services · About · Contact").waitFor();
  await button("Go to my site").click();
  await page.getByRole("heading", { name: "Waiting for you" }).waitFor();

  const { settings } = await env.api("GET", "settings");
  assert.deepEqual(settings.locales, ["fa", "en"]);
  assert.equal(settings.defaultLocale, "fa");
  assert.equal((await env.api("GET", "pages")).items.length, 4);
  const live = await page.request.get(`${env.origin}/en/`);
  assert.match(await live.text(), /Example Works/);

  await page.goto(`${env.origin}/admin/welcome`);
  await page.getByRole("heading", { name: "Waiting for you" }).waitFor();
  assert.equal(await page.getByText("Set up your website").count(), 0, "a site with content is left alone");
});
