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

/** A waiting page with two sections in both languages; answers how the preview has it now. */
async function pageWithSections(slug) {
  made += 1;
  const id = `01J${String(made).padStart(23, "0")}`;
  const translations = ["en", "fa"].map((locale) => ({
    locale,
    title: `Page ${slug}`,
    slug,
    blocks: [
      { id: sectionId(1), type: "hero", data: { heading: `Hero ${locale}` } },
      {
        id: sectionId(2),
        type: "text-image",
        data: { heading: `Story ${locale}`, body: words(`Old ${locale}`) },
      },
    ],
  }));
  await env.api("POST", "site-draft/changes", { changes: [{ op: "add_page", id, translations }], seen: {} });
  await open();
  await change(`Page: Page ${slug}`).getByRole("button", { name: "Show" }).click();
  await section("Hero: Hero en").waitFor();
  const read = () => env.api("GET", `site-draft/part?key=page:${id}`);
  return { id, read, blocks: async (n) => (await read()).data.translations[n].blocks };
}

test("a person hides, moves and removes a section", async () => {
  const page = await pageWithSections("order");
  await section("Hero: Hero en").getByRole("button", { name: "Hide" }).click();
  await section("Hero: Hero en").getByText("Hidden").waitFor();
  assert.equal((await page.blocks(1))[0].hidden, true);
  await section("Text image: Story en").getByRole("button", { name: "Move up" }).click();
  await env.page.getByText("The section is moved.").waitFor();
  assert.deepEqual(
    (await page.blocks(1)).map((b) => b.type),
    ["text-image", "hero"],
  );
  await section("Hero: Hero en").getByRole("button", { name: "Remove" }).click();
  await env.page.getByText("Removed. Undo brings it back.").waitFor();
  assert.equal((await page.blocks(0)).length, 1);
});
