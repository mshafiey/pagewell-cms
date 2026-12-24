import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite({}, { sharedEmail: true });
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
  assert.equal(await page.getByText("Try a sample site").count(), 0, "a site with content is left alone");
});

test("the owner is reminded of a shared email sender, reads how to change it, and hides it", async () => {
  const { page } = env;
  const card = page.getByRole("region", { name: "One thing is temporary" });
  await card.getByRole("button", { name: "How to set up your own emails" }).click();
  await page.getByText("You need your own address first").waitFor();
  await button("OK").click();
  await card.getByRole("button", { name: "Hide for now" }).click();
  await card.waitFor({ state: "detached" });
  await page.reload();
  await page.getByRole("heading", { name: "Waiting for you" }).waitFor();
  assert.equal(await card.count(), 0, "still hidden after a reload");
});

test("languages chosen before the site's settings arrive stay chosen", async () => {
  const late = await startSite();
  try {
    await late.signedInOwner();
    const { page } = late;
    let answer = () => {};
    const waits = new Promise((resolve) => {
      answer = resolve;
    });
    await page.route("**/api/admin/settings", async (route) => {
      await waits;
      await route.continue();
    });
    await page.goto(`${late.origin}/admin/welcome`);
    const persian = page.getByRole("button", { name: "فارسی", exact: true });
    await persian.click();
    const arrived = page.waitForResponse("**/api/admin/settings");
    answer();
    await (await arrived).finished();
    await page.getByLabel("Site name").fill("Example Works");
    assert.equal(await persian.getAttribute("aria-pressed"), "true");
  } finally {
    await late.close();
  }
});
