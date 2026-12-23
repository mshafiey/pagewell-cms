import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

// "Edit my website" on a site that just began: the way every owner meets it first.
let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const blocks = async () => {
  const { items } = await env.api("GET", "pages?status=published&limit=50");
  const home = items.find((p) => p.isHome);
  return home?.translations.find((t) => t.locale === "en").blocks ?? [];
};

/** Adds a section, types over its heading, and applies. */
async function addSection(heading, { page = env.page, tap = false } = {}) {
  const frame = () => page.frameLocator('iframe[title="Your website"]');
  await page.goto(`${env.origin}/admin/edit`);
  await frame().getByRole("button", { name: "+ Add section" }).last().click();
  const picker = page.getByRole("dialog");
  await picker.getByRole("button", { name: "Hero", exact: true }).first().click();
  await picker.waitFor({ state: "detached" });
  const section = frame().locator(".pw-b").last();
  await section.waitFor();
  const words = section.locator("h1,h2,h3").first();
  await (tap ? words.tap() : words.click());
  const card = page.getByRole("region", { name: "Change this part" });
  await card.getByRole("textbox").first().fill(heading);
  await frame().getByRole("heading", { name: heading }).waitFor();
  await page.getByRole("button", { name: /^Apply/ }).click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /^Apply/ })
    .click();
  await page.getByText("Your changes are on the website now.").waitFor();
}

test("the first section goes on the empty front page", async () => {
  await env.page.setViewportSize({ width: 1440, height: 900 });
  await addSection("Hello from a computer");
  assert.equal((await blocks()).length, 1);
});

test("the same on a phone", async () => {
  const storageState = await env.page.context().storageState();
  const phone = { viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true };
  const context = await env.page
    .context()
    .browser()
    .newContext({ ...phone, storageState });
  const page = await context.newPage();
  page.setDefaultTimeout(8000);
  await addSection("Hello from a phone", { page, tap: true });
  await context.close();
  assert.equal((await blocks()).length, 2);
});

test("a site without a front page gets one with its first section", async () => {
  const { page } = env;
  await page.setViewportSize({ width: 1440, height: 900 });
  await env.withoutFrontPage();
  await page.goto(`${env.origin}/admin/edit`);
  const add = page
    .frameLocator('iframe[title="Your website"]')
    .getByRole("button", { name: "+ Add section" });
  await add.click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancel" }).click();
  const { items } = await env.api("GET", "pages?limit=50");
  assert.equal(items.filter((p) => p.isHome).length, 0, "nothing is made for a cancelled choice");
  assert.equal((await blocks()).length, 0);
  await addSection("Hello again");
  assert.equal((await blocks()).length, 1);
});
