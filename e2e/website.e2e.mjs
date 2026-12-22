import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const frame = () => env.page.frameLocator('iframe[title="Preview of the page"]');
const button = (name) => env.page.getByRole("button", { name, exact: true });
const change = (item) => env.page.getByRole("listitem", { name: item });

let made = 0;

/** A waiting new page with a menu link to it, as `change_website` of the AI makes them. */
async function addPage(slug) {
  made += 1;
  const id = `01J${String(made).padStart(23, "0")}`;
  const translations = ["en", "fa"].map((locale) => ({ locale, title: `Page ${slug}`, slug, blocks: [] }));
  const { rev } = await env.api("GET", "site-draft/part?key=menu:main:en");
  const item = { label: `Go to ${slug}`, target: { kind: "page", id } };
  const changes = [
    { op: "add_page", id, translations },
    { op: "add_menu_item", menu: "main", locale: "en", item },
  ];
  await env.api("POST", "site-draft/changes", { changes, seen: { "menu:main:en": rev } });
  return id;
}

/** The screen the AI's `editorUrl` opens. */
async function open() {
  await env.page.goto(`${env.origin}/admin/edit`);
  await env.page.getByRole("heading", { name: "Edit my website" }).waitFor();
}

const isLive = async (id) => (await env.api("GET", "pages?limit=50")).items.some((page) => page.id === id);

beforeEach(async () => {
  const { parts } = await env.api("GET", "site-draft");
  if (parts.length > 0) await env.api("POST", "site-draft/throw-away", {});
});

test("a waiting page shows in the preview, and Apply makes it live", async () => {
  const id = await addPage("team");
  await open();
  await change("Page: Page team").getByRole("button", { name: "Show" }).click();
  await frame().getByText("Page team").first().waitFor();
  assert.equal(await isLive(id), false);
  await button("Apply").click();
  await env.page.getByText("The changes are live.").waitFor();
  assert.equal(await isLive(id), true);
  await env.page.getByText("Nothing. The preview shows your live website.").waitFor();
});

test("a click on a link in the preview does not leave it", async () => {
  await addPage("links");
  await open();
  const link = frame().getByRole("link", { name: "Go to links" }).first();
  await link.click({ force: true });
  await link.press("Enter");
  await link.waitFor();
  assert.equal(await env.page.locator("iframe").evaluate((el) => el.contentDocument.URL), "about:srcdoc");
});

test("no script runs in the preview", async () => {
  await open();
  await frame().locator("body").waitFor();
  const ran = await env.page.locator("iframe").evaluate((el) => {
    const script = el.contentDocument.createElement("script");
    script.textContent = "parent.document.title = 'ran'";
    el.contentDocument.body.append(script);
    return document.title;
  });
  assert.equal(ran, "Edit my website");
});

test("a page that cannot be drawn leaves no old picture", async () => {
  await addPage("gone");
  await open();
  await frame().getByText("Go to gone").first().waitFor({ state: "attached" });
  await env.page.route("**/site-draft/preview?*", (route) => route.fulfill({ status: 500, body: "{}" }));
  await button("Undo").click();
  await env.page.getByText("Could not draw this page.").waitFor();
  assert.equal(await frame().getByText("Go to gone").count(), 0);
  await env.page.unroute("**/site-draft/preview?*");
});

test("throw away takes the change out, and Undo brings it back", async () => {
  await addPage("maybe");
  await open();
  await button("Throw away all").click();
  await env.page.getByText("Nothing. The preview shows your live website.").waitFor();
  await button("Undo").click();
  await change("Page: Page maybe").waitFor();
});

test("go back puts the older website into the preview only", async () => {
  const id = await addPage("later");
  await open();
  await button("Apply").click();
  await env.page.getByText("The changes are live.").waitFor();
  await button("Go back to before this").first().click();
  await change("Page: Page later").getByText("Removed").waitFor();
  assert.equal(await isLive(id), true, "still live until Apply");
});

test("a change that came after this person looked is not applied unseen", async () => {
  await addPage("first");
  await open();
  await change("Page: Page first").waitFor();
  const other = await env.api("GET", "site-draft/part?key=look");
  await env.api("POST", "site-draft/changes", {
    changes: [{ op: "set_look", timeZone: "Europe/Berlin" }],
    seen: { look: other.rev },
  });
  await button("Apply").click();
  await env.page.getByRole("alert").waitFor();
  await change("Look, opening hours and time zone").waitFor();
});

test("the Check names a page without a menu link, says how to fix it and shows the page", async () => {
  const id = `01K${"0".repeat(23)}`;
  const translations = ["en", "fa"].map((locale) => ({
    locale,
    title: "Page alone",
    slug: "alone",
    blocks: [],
  }));
  await env.api("POST", "site-draft/changes", { changes: [{ op: "add_page", id, translations }], seen: {} });
  await open();
  await env.page.getByText(/^Check: \d+ things? to look at$/).click();
  const item = env.page
    .getByRole("list", { name: "Persian" })
    .getByRole("listitem")
    .filter({ hasText: "Page alone" });
  await item.getByText("No menu link opens this page.").waitFor();
  await item.getByText("Ask your AI assistant to add this page to the main or footer menu.").waitFor();
  await item.getByRole("button", { name: "Show Page alone in Persian" }).click();
  await frame().locator("html[lang=fa]").waitFor();
  await frame().getByText("Page alone").first().waitFor();

  await button("Throw away").click();
  await env.page.getByText("Thrown away. Undo brings it back.").waitFor();
  await item.waitFor({ state: "detached" });
});

test("the Check offers no preview of a page that is not in that language yet", async () => {
  const id = `01M${"0".repeat(23)}`;
  const translations = [{ locale: "en", title: "Page half", slug: "half", blocks: [] }];
  await env.api("POST", "site-draft/changes", { changes: [{ op: "add_page", id, translations }], seen: {} });
  await open();
  await env.page.getByText(/^Check: \d+ things? to look at$/).click();
  const lineIn = (language) =>
    env.page.getByRole("list", { name: language }).getByRole("listitem").filter({ hasText: "Page half" });
  await lineIn("Persian").getByText("Ask your AI assistant to write this page in Persian.").waitFor();
  assert.equal(await lineIn("Persian").getByRole("button").count(), 0);
  assert.equal(await lineIn("English").getByRole("button", { name: "Show Page half in English" }).count(), 1);
});

const words = (text) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const sectionId = (n) => `01S${String(n).padStart(23, "0")}`;
const section = (name) =>
  env.page.getByRole("region", { name: "Sections of this page" }).getByRole("listitem", { name });

const press = (name, action) => section(name).getByRole("button", { name: action }).click();
const hero = (n, locale) => ({ id: sectionId(n), type: "hero", data: { heading: `Hero ${locale}` } });
const story = (n, locale) => ({
  id: sectionId(n),
  type: "text-image",
  data: { heading: `Story ${locale}`, body: words(`Old ${locale}`) },
});

/** A waiting page with these sections per language, on show; answers how the preview has it now. */
async function pageWithSections(slug, sections) {
  made += 1;
  const id = `01J${String(made).padStart(23, "0")}`;
  const translations = Object.entries(sections).map(([locale, blocks]) => ({
    locale,
    title: `Page ${slug}`,
    slug,
    blocks,
  }));
  await env.api("POST", "site-draft/changes", { changes: [{ op: "add_page", id, translations }], seen: {} });
  await open();
  await change(`Page: Page ${slug}`).getByRole("button", { name: "Show" }).click();
  await section("Hero: Hero en").waitFor();
  const read = () => env.api("GET", `site-draft/part?key=page:${id}`);
  return { id, blocks: async (n) => (await read()).data.translations[n].blocks };
}

/** Waits until the button with this name has the focus. */
const focused = (name) =>
  env.page.waitForFunction((label) => document.activeElement?.getAttribute("aria-label") === label, name);

test("a person hides, moves and removes a section in every language, from the second one too", async () => {
  const page = await pageWithSections("order", {
    en: [hero(1, "en"), story(2, "en")],
    fa: [hero(3, "fa"), story(4, "fa")],
  });
  await env.page.getByLabel("Language").selectOption("fa");
  await press("Hero: Hero fa", "Hide from visitors");
  await section("Hero: Hero fa").getByText("Hidden from visitors", { exact: true }).waitFor();
  await env.page.getByText("Hidden. Visitors see this only after Apply.").waitFor();
  await focused("Show to visitors: section 1, Hero: Hero fa");
  assert.deepEqual([(await page.blocks(0))[0].hidden, (await page.blocks(1))[0].hidden], [true, true]);
  await press("Text image: Story fa", "Move up");
  await env.page.getByText("Moved. Visitors see this only after Apply.").waitFor();
  // "Move up" is off for the first section, so its first button gets the focus.
  await focused("Hide from visitors: section 1, Text image: Story fa");
  for (const n of [0, 1])
    assert.deepEqual(
      (await page.blocks(n)).map((b) => b.type),
      ["text-image", "hero"],
    );
  await press("Hero: Hero fa", "Remove");
  await env.page.getByText("Removed. Visitors see this only after Apply.").waitFor();
  await env.page.waitForFunction(() => document.activeElement?.id === "sections-title");
  assert.deepEqual([(await page.blocks(0)).length, (await page.blocks(1)).length], [1, 1]);
});

test("a section that is not in every language says so, and so does its change", async () => {
  const page = await pageWithSections("extra", {
    en: [hero(1, "en"), story(2, "en")],
    fa: [hero(1, "fa")],
  });
  assert.equal(await section("Hero: Hero en").getByText("Only in").count(), 0);
  await section("Text image: Story en").getByText("Only in English").waitFor();
  await press("Text image: Story en", "Hide from visitors");
  await env.page.getByText("Hidden in English. Visitors see this only after Apply.").waitFor();
  assert.equal((await page.blocks(1))[0].hidden, undefined);
});

test("a page that cannot be drawn offers no sections of the page before it", async () => {
  const page = await pageWithSections("fails", { en: [hero(1, "en")] });
  await env.page.getByLabel("Language").selectOption("fa");
  await env.page.getByRole("alert").waitFor();
  assert.equal(await section("Hero: Hero en").count(), 0);
  await env.page.getByLabel("Language").selectOption("en");
  await section("Hero: Hero en").waitFor();
  await env.page.route("**/site-draft/preview?*", (route) => route.abort());
  await env.page.getByRole("combobox", { name: "Page" }).selectOption("front");
  await env.page.getByRole("alert").waitFor();
  assert.equal(await env.page.getByRole("region", { name: "Sections of this page" }).count(), 0);
  await env.page.unroute("**/site-draft/preview?*");
  assert.equal((await page.blocks(0)).length, 1);
});
