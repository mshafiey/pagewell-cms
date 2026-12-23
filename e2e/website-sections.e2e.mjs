import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";
import { browserJpeg, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

beforeEach(async () => {
  const { parts } = await env.api("GET", "site-draft");
  if (parts.length > 0) await env.api("POST", "site-draft/throw-away", {});
});

const frame = () => env.page.frameLocator('iframe[title="Preview of the page"]');
const button = (name) => env.page.getByRole("button", { name, exact: true });

let made = 0;

const words = (text) => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const sectionId = (n) => `01S${String(n).padStart(23, "0")}`;
const section = (name) =>
  env.page.getByRole("region", { name: "Sections of this page" }).getByRole("listitem", { name });
const form = () => env.page.getByRole("form", { name: "Change the section" });

const press = (name, action) => section(name).getByRole("button", { name: action }).click();
const hero = (n, locale) => ({ id: sectionId(n), type: "hero", data: { heading: `Hero ${locale}` } });
const story = (n, locale) => ({
  id: sectionId(n),
  type: "text-image",
  data: { heading: `Story ${locale}`, body: words(`Old ${locale}`) },
});

const BOTH = { en: [hero(1, "en"), story(2, "en")], fa: [hero(1, "fa"), story(2, "fa")] };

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
  await env.page.goto(`${env.origin}/admin/edit`);
  await env.page
    .getByRole("listitem", { name: `Page: Page ${slug}` })
    .getByRole("button", { name: "Show" })
    .click();
  await section("Hero: Hero en").waitFor();
  const read = () => env.api("GET", `site-draft/part?key=page:${id}`);
  return { id, read, blocks: async (n) => (await read()).data.translations[n].blocks };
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
  await focused("Change: section 1, Text image: Story fa");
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

test("a person changes the words, the link and the photo of a section, and Undo takes it back", async () => {
  const jpeg = await browserJpeg(env.page);
  const meta = { filename: "sea.jpg", mimeType: "image/jpeg", size: jpeg.length, width: 1000, height: 600 };
  const sent = await env.page.request.post(
    `${env.origin}/api/admin/media?meta=${encodeURIComponent(JSON.stringify({ ...meta, alt: [] }))}`,
    { data: jpeg, headers: { origin: env.origin, "content-type": "image/jpeg" } },
  );
  const { id: mediaId } = await sent.json();
  const page = await pageWithSections("words", BOTH);
  await press("Hero: Hero en", "Change");
  await form().getByLabel("Heading", { exact: true }).fill("Hello by hand");
  await form().getByLabel("Label", { exact: true }).fill("Write to us");
  await button("Save to the preview").click();
  await form().getByRole("alert").getByText("Button, Link address").waitFor();
  await form().getByLabel("Link address").fill("/en/contact");
  await button("Choose photo").click();
  await env.page.getByRole("button", { name: "sea.jpg" }).click();
  await button("Use chosen photos").click();
  await button("Save to the preview").click();
  await env.page.getByText("Saved to the preview.").waitFor();
  await focused("Change: section 1, Hero: Hello by hand");
  await frame().getByText("Hello by hand").first().waitFor();

  const [en] = await page.blocks(0);
  const [fa] = await page.blocks(1);
  assert.deepEqual(en.data, {
    heading: "Hello by hand",
    cta: { label: "Write to us", href: "/en/contact" },
    mediaId,
  });
  assert.deepEqual(fa.data, { heading: "Hero fa", mediaId }, "the photo in every language, the words in one");
  await button("Undo").click();
  await section("Hero: Hero en").waitFor();
  assert.deepEqual((await page.blocks(0))[0].data, { heading: "Hero en" });
});

test("words typed while the AI changed the same page are kept, and leaving asks first", async () => {
  const page = await pageWithSections("both", BOTH);
  await press("Text image: Story en", "Change");
  await form().getByRole("textbox", { name: "Body" }).fill("Words by hand");
  const changes = env.page.locator("[inert]", { hasText: "What changed" });
  assert.equal(await changes.count(), 1, "the rest of the screen waits");
  const { rev } = await page.read();
  const byAi = { op: "set_section", page: page.id, section: sectionId(2), locale: "en" };
  await env.api("POST", "site-draft/changes", {
    changes: [{ ...byAi, path: "data.heading", value: "Story of the AI" }],
    seen: { [`page:${page.id}`]: rev },
  });
  await button("Save to the preview").click();
  await form().getByRole("alert").getByText("Not saved yet: the page changed").waitFor();
  assert.equal(await form().getByLabel("Heading", { exact: true }).inputValue(), "Story of the AI");
  await form().getByText("Words by hand").waitFor();

  env.page.once("dialog", (dialog) => dialog.dismiss());
  await env.page.getByRole("link", { name: "Posts", exact: true }).click();
  await button("Save to the preview").click();
  await env.page.getByText("Saved to the preview.").waitFor();
  const { data } = (await page.blocks(0))[1];
  assert.equal(data.heading, "Story of the AI");
  assert.deepEqual(data.body, words("Words by hand"));
});

test("cards the AI changes while a person changes another one are kept, and two changes of one card are named", async () => {
  const card = (title) => ({ title, body: `About ${title}` });
  const cards = (...list) => ({ id: sectionId(3), type: "cards", data: { heading: "Offers", cards: list } });
  const [one, two] = ["One", "Two"].map(card);
  const page = await pageWithSections("cards", { en: [hero(1, "en"), cards(one, two)] });
  await press("Cards: Offers", "Change");
  const title = (n) =>
    form()
      .getByRole("group", { name: `Card ${n}` })
      .getByLabel("Title", { exact: true });
  await title(1).fill("One by hand");
  const byAi = { op: "set_section", page: page.id, section: sectionId(3), locale: "en", path: "data.cards" };
  const aiSaves = async (...value) => {
    const { rev } = await page.read();
    await env.api("POST", "site-draft/changes", {
      changes: [{ ...byAi, value }],
      seen: { [`page:${page.id}`]: rev },
    });
  };
  const twoOfTheAi = { ...two, title: "Two of the AI" };
  await aiSaves(one, twoOfTheAi, card("Three"));
  await button("Save to the preview").click();
  await form().getByRole("alert").waitFor();
  assert.equal(await title(1).inputValue(), "One by hand");
  assert.equal(await title(2).inputValue(), "Two of the AI");
  assert.equal(await title(3).inputValue(), "Three");

  // The AI removes the first card, so the words typed there must not land on the next one.
  await aiSaves(twoOfTheAi, card("Three"));
  await button("Save to the preview").click();
  await form()
    .getByRole("alert")
    .getByText(/^Cards: the newer one is .*Two of the AI/)
    .waitFor();
  assert.equal(await title(1).inputValue(), "One by hand");
  await button("Save to the preview").click();
  await env.page.getByText("Saved to the preview.").waitFor();
  const { data } = (await page.blocks(0))[1];
  assert.deepEqual(data.cards, [{ ...one, title: "One by hand" }, twoOfTheAi, card("Three")]);
});

test("words typed during a save wait for the next one, on top of what somebody else changed", async () => {
  const page = await pageWithSections("during", BOTH);
  await press("Hero: Hero en", "Change");
  const heading = form().getByLabel("Heading", { exact: true });
  await heading.fill("First");
  await env.page.route("**/site-draft/changes", async (route) => {
    const response = await route.fetch();
    await heading.fill("First and second");
    const byAi = { op: "set_section", page: page.id, section: sectionId(1), locale: "en" };
    await env.api("POST", "site-draft/changes", {
      changes: [{ ...byAi, path: "data.subheading", value: "Line of the AI" }],
      seen: { [`page:${page.id}`]: (await page.read()).rev },
    });
    await route.fulfill({ response });
  });
  await button("Save to the preview").click();
  await env.page.waitForFunction(() =>
    [...document.querySelectorAll("pw-section-edit input")].some((i) => i.value === "Line of the AI"),
  );
  await env.page.unroute("**/site-draft/changes");
  assert.equal(await heading.inputValue(), "First and second");
  await button("Save to the preview").click();
  await env.page.getByText("Saved to the preview.").waitFor();
  const { data } = (await page.blocks(0))[0];
  assert.deepEqual(data, { heading: "First and second", subheading: "Line of the AI" });
});

test("another language closes the form, and a section in one language says nothing about the others", async () => {
  await pageWithSections("closes", { ...BOTH, en: [...BOTH.en, hero(5, "extra")] });
  await press("Hero: Hero en", "Change");
  await form().getByText("change in English only.").waitFor();
  await env.page.getByLabel("Language").selectOption("fa");
  await section("Hero: Hero fa").waitFor();
  assert.equal(await form().count(), 0);
  await press("Hero: Hero fa", "Change");
  const words = env.page.locator("pw-section-edit [dir=rtl]");
  assert.equal(await words.locator("input").first().inputValue(), "Hero fa");
  await button("Cancel").click();
  await focused("Change: section 1, Hero: Hero fa");
  await env.page.getByLabel("Language").selectOption("en");
  await press("Hero: Hero extra", "Change");
  await form().waitFor();
  assert.equal(await form().getByText("change in English only.").count(), 0);
  await env.page.route("**/api/admin/site-draft", (route) => route.abort());
  await button("Cancel").click();
  await env.page.getByText("Could not load the preview again.").waitFor();
  await env.page.unroute("**/api/admin/site-draft");
  assert.equal(await form().count(), 0, "the form closes also when the screen cannot be read again");
});
