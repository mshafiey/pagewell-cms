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
/** Presses a save button and waits for the server's yes: "Saved." of the save before may still show. */
async function save(name) {
  const answer = env.page.waitForResponse(
    (r) => r.request().method() === "PUT" && r.url().endsWith("/api/admin/settings"),
  );
  await button(name).click();
  assert.equal((await answer).status(), 200);
  await env.page.getByRole("status").getByText("Saved.").waitFor();
}
const field = (name) => env.page.getByLabel(name, { exact: true });
const settings = async () => (await env.api("GET", "settings")).settings;
const live = async (path) => (await env.page.request.get(`${env.origin}${path}`)).text();

async function open(screen) {
  await env.page.goto(`${env.origin}/admin/`);
  await env.page.getByRole("link", { name: "Settings", exact: true }).click();
  await env.page.getByRole("main").getByRole("link", { name: screen }).click();
}

test("the owner changes the name and contact data in each language, and another person's change stays", async () => {
  const { page } = env;
  await open(/^Site and languages/);
  await field("Site name in Persian").fill("");
  await button("Save").click();
  await page.getByText("Give your website a name.").waitFor();
  await field("Site name in Persian").fill("نمونه");
  await save("Save");

  await field("Phone in English").fill("+49 30 123456");
  await env.api("PUT", "settings", { siteTexts: [{ locale: "fa", slogan: "کار خوب" }] });
  await save("Save site texts");
  const now = await settings();
  assert.deepEqual(now.siteTexts, [
    { locale: "en", phone: "+49 30 123456" },
    { locale: "fa", slogan: "کار خوب" },
  ]);
  assert.equal(await field("Slogan in Persian").inputValue(), "کار خوب", "the other person's words show");
  assert.match(await live("/fa/"), /نمونه/);
});

test("the owner adds a language, turns one off and changes the main one; leaving with unsaved words asks", async () => {
  const { page } = env;
  await open(/^Site and languages/);
  await page.getByRole("checkbox", { name: "German" }).check();
  assert.equal(await field("Site name in German").inputValue(), "E2E site");
  await page.getByRole("checkbox", { name: "Persian" }).uncheck();
  await field("Default language").selectOption("de");

  const asked = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "Posts", exact: true }).click();
  await asked;
  await save("Save");
  await field("Slogan in German").waitFor();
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
  await open(/^Connections/);
  await page.getByLabel("Google Search Console code").fill("no code!");
  await button("Save codes").click();
  await page.getByText("This is not a code.").waitFor();

  const tag = '<meta name="google-site-verification" content="abc_DEF-12345" />';
  await page.getByLabel("Google Search Console code").fill(tag);
  await save("Save codes");
  await page.getByLabel("AI assistants may read my website").uncheck();
  await save("Save choices");
  assert.equal(await page.getByLabel("Google Search Console code").inputValue(), "abc_DEF-12345");
  assert.match(await live("/de/"), /google-site-verification" content="abc_DEF-12345"/);
  assert.match(await live("/robots.txt"), /ChatGPT-User\nDisallow: \//);
});

test("the copy is one export file with the content and no passwords", async () => {
  const { page } = env;
  await open(/^Site and languages/);
  const downloading = page.waitForEvent("download");
  await button("Export all").click();
  const download = await downloading;
  assert.match(download.suggestedFilename(), /^pagewell-export-\d{4}-\d\d-\d\d\.json$/);
  const copy = JSON.parse(await readFile(await download.path(), "utf8"));
  assert.equal(copy.format, "pagewell-export");
  assert.ok(copy.tables.pages.length > 0);
  assert.equal("user_passwords" in copy.tables, false);
});

test("a session that ended leads to sign in, also with unsaved words", async () => {
  const { page } = env;
  await open(/^Site and languages/);
  await page.getByLabel("Slogan in German").fill("Too late");
  await page.context().clearCookies();
  await button("Save site texts").click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
});
