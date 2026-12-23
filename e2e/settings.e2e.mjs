import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  await env.useStarterTheme();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const saved = () => env.page.getByRole("status").getByText("Saved.").waitFor();
const settings = async () => (await env.api("GET", "settings")).settings;
const live = async (path) => (await env.page.request.get(`${env.origin}${path}`)).text();

async function open(screen) {
  await env.page.goto(`${env.origin}/admin/`);
  await env.page.getByRole("link", { name: "Settings", exact: true }).click();
  await env.page.getByRole("main").getByRole("link", { name: screen }).click();
}

test("the owner changes the name and contact data in each language, and another person's change stays", async () => {
  const { page } = env;
  await open("Name and languages");
  const persian = page.getByRole("region", { name: "Persian" });
  await page.getByRole("region", { name: "English" }).getByLabel("Phone").fill("+49 30 123456");
  await persian.getByLabel("Name").fill("");
  await button("Save").click();
  await persian.getByText("Give your website a name.").waitFor();
  assert.equal((await settings()).siteTexts, undefined, "nothing saved");

  await env.api("PUT", "settings", { siteTexts: [{ locale: "fa", slogan: "کار خوب" }] });
  await persian.getByLabel("Name").fill("نمونه");
  await button("Save").click();
  await saved();
  const now = await settings();
  assert.deepEqual(now.siteTexts, [
    { locale: "en", phone: "+49 30 123456" },
    { locale: "fa", slogan: "کار خوب" },
  ]);
  assert.equal(await persian.getByLabel("Slogan").inputValue(), "کار خوب", "the other person's words show");
  assert.match(await live("/fa/"), /نمونه/);
});

test("the owner adds a language, turns one off and changes the main one; leaving with unsaved words asks", async () => {
  const { page } = env;
  await open("Name and languages");
  await page.getByRole("checkbox", { name: "German" }).check();
  await page.getByText("German starts empty").waitFor();
  assert.equal(
    await page.getByRole("region", { name: "German" }).getByLabel("Name").inputValue(),
    "E2E site",
  );
  await page.getByRole("checkbox", { name: "Persian" }).uncheck();
  await page.getByText("When you save, visitors no longer see Persian.").waitFor();
  await page.getByLabel("Main language").selectOption("de");

  const asked = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Posts", exact: true }).click();
  await asked;
  await button("Save").click();
  await saved();
  assert.equal((await page.request.get(`${env.origin}/fa/`)).status(), 404);
  const now = await settings();
  assert.deepEqual([now.locales, now.defaultLocale], [["de", "en"], "de"]);
  assert.ok(
    now.siteName.some((n) => n.locale === "fa"),
    "the words of a language that is off are kept",
  );
});

test("the owner pastes the line from Google and closes the site for AI assistants", async () => {
  const { page } = env;
  await open("Search engines and AI");
  await page.getByLabel("Google Search Console").fill("no code!");
  await button("Save").click();
  await page.getByText("This is not a code.").waitFor();

  const tag = '<meta name="google-site-verification" content="abc_DEF-12345" />';
  await page.getByLabel("Google Search Console").fill(tag);
  await page.getByLabel("AI assistants may read my website").uncheck();
  await button("Save").click();
  await saved();
  assert.equal(await page.getByLabel("Google Search Console").inputValue(), "abc_DEF-12345");
  assert.match(await live("/de/"), /google-site-verification" content="abc_DEF-12345"/);
  assert.match(await live("/robots.txt"), /ChatGPT-User\nDisallow: \//);
});

test("the copy is one export file with the content and no passwords", async () => {
  const { page } = env;
  await open("Download a copy");
  const downloading = page.waitForEvent("download");
  await button("Download the copy").click();
  const download = await downloading;
  assert.match(download.suggestedFilename(), /^pagewell-export-\d{4}-\d\d-\d\d\.json$/);
  const copy = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(copy.format, "pagewell-export");
  assert.ok(copy.tables.pages.length > 0);
  assert.equal("user_passwords" in copy.tables, false);
});

test("a session that ended leads to sign in, also with unsaved words", async () => {
  const { page } = env;
  await open("Name and languages");
  await page.getByLabel("Slogan").first().fill("Too late");
  await page.context().clearCookies();
  await button("Save").click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
});
