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

  await button("Set up my website").click();
  await page.getByText("Give your website a name.").waitFor();
  assert.equal((await env.api("GET", "settings")).version, "default", "nothing saved without a name");

  await page.getByLabel("Name of your website").fill("Example Works");
  await page.getByRole("checkbox", { name: "Persian" }).check();
  await page.getByLabel("Main language").selectOption("fa");
  await button("Set up my website").click();
  await page.getByRole("status").getByText("Your website is set up.").waitFor();
  assert.equal(await button("Set up my website").count(), 0);

  const { settings } = await env.api("GET", "settings");
  assert.deepEqual(settings.locales, ["fa", "en"]);
  assert.equal(settings.defaultLocale, "fa");
  assert.equal((await env.api("GET", "pages")).items.length, 3);
  const live = await page.request.get(`${env.origin}/en/`);
  assert.match(await live.text(), /Example Works/);

  await page.reload();
  await page.getByRole("heading", { name: "Waiting for you" }).waitFor();
  assert.equal(await page.getByText("Set up your website").count(), 0, "a site with content is left alone");
});
