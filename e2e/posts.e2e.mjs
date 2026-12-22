import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { browserJpeg, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const text = (words, ...marks) => ({ type: "text", text: words, ...(marks.length > 0 && { marks }) });
const p = (...content) => ({ type: "paragraph", content });
const li = (...content) => ({ type: "listItem", content });
const bold = { type: "bold" };
const link = { type: "link", attrs: { href: "https://example.com/a" } };

/** Every kind of text and part a post may hold. */
const FULL = [
  { type: "heading", attrs: { level: 2 }, content: [text("Title "), text("two", { type: "italic" })] },
  p(text("Plain, "), text("bold link", bold, link), { type: "hardBreak" }, text("next line")),
  p(),
  { type: "bulletList", content: [li(p(text("one")), { type: "bulletList", content: [li(p(text("in")))] })] },
  {
    type: "orderedList",
    attrs: { start: 3, checks: true },
    content: [li(p(text("three")), p(text("more")))],
  },
  { type: "blockquote", content: [p(text("quoted", { type: "underline" }))] },
  { type: "codeBlock", attrs: { language: "js" }, content: [text("a();\n  b();")] },
  { type: "horizontalRule" },
  { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } },
  { type: "callout", attrs: { kind: "info", title: "In short" }, content: [p(text("boxed"))] },
  p(text("The end")),
];

async function makePost(slug, content) {
  const translations = [{ locale: "en", title: `Post ${slug}`, slug, body: { type: "doc", content } }];
  return env.api("POST", "posts", { translations });
}

async function open(id) {
  await env.page.goto(`${env.origin}/admin/posts/${id}`);
  const area = env.page.getByRole("textbox", { name: "Text", exact: true }).first();
  await area.waitFor();
  return area;
}

const saved = async (id) => (await env.api("GET", `posts/${id}`)).translations[0].body.content;

async function save() {
  await env.page.getByRole("button", { name: "Save", exact: true }).click();
  await env.page.getByText("Saved.", { exact: true }).waitFor();
}

/** Selects all of the text and pastes `html` over it, as Ctrl+V does. */
async function pasteOver(area, html) {
  await area.click();
  await env.page.keyboard.press("ControlOrMeta+a");
  await area.evaluate((el, markup) => {
    const clipboardData = new DataTransfer();
    clipboardData.setData("text/html", markup);
    el.dispatchEvent(new ClipboardEvent("paste", { clipboardData, bubbles: true, cancelable: true }));
  }, html);
}

test("a new post is written, saved and published from the editor", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/posts`);
  await page.getByRole("link", { name: "Write a new post" }).click();
  await page.getByLabel("Title", { exact: true }).first().fill("Our first news");
  const area = page.getByRole("textbox", { name: "Text", exact: true }).first();
  await area.click();
  await page.keyboard.type("Good morning");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await page.keyboard.type("Today");
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByText("The post is live.").waitFor();

  const id = new URL(page.url()).pathname.split("/").at(-1);
  const post = await env.api("GET", `posts/${id}`);
  assert.equal(post.status, "published");
  assert.equal(post.translations[0].slug, "our-first-news");
  assert.deepEqual(post.translations[0].body.content, [
    p(text("Good morning")),
    { type: "heading", attrs: { level: 2 }, content: [text("Today")] },
  ]);
});

test("a change in the text keeps every other part of the post as it was", async () => {
  const { id } = await makePost("full", FULL);
  await open(id);
  await env.page.getByText("The end").click();
  await env.page.keyboard.press("End");
  await env.page.keyboard.type("!");
  await save();
  assert.deepEqual(await saved(id), [...FULL.slice(0, -1), p(text("The end!"))]);
  await env.page.getByRole("button", { name: "Undo", exact: true }).click();
  await save();
  assert.deepEqual(await saved(id), FULL, "undo still works after a save");
});

test("the tools make lists, quotes and links", async () => {
  const { page } = env;
  const { id } = await makePost("tools", [p(text("words"))]);
  const area = await open(id);
  const use = (name) => page.getByRole("button", { name, exact: true }).click();
  await area.click();
  await page.keyboard.press("ControlOrMeta+a");
  await use("Link");
  await page.getByLabel("Link address").fill("javascript:alert(1)");
  await use("Add link");
  await page.getByRole("alert").waitFor();
  await page.getByLabel("Link address").fill("example.com/a");
  await use("Add link");
  await use("Bullets");
  await save();
  assert.deepEqual(await saved(id), [{ type: "bulletList", content: [li(p(text("words", link)))] }]);
  await use("Bullets");
  await use("Quote");
  await save();
  assert.deepEqual(await saved(id), [{ type: "blockquote", content: [p(text("words", link))] }]);
  await use("Text");
  await save();
  assert.deepEqual(await saved(id), [p(text("words", link))]);
});

test("pasted HTML brings its text and simple formats, never code or foreign parts", async () => {
  const { page } = env;
  const { id } = await makePost("pasted", [p(text("old"))]);
  const area = await open(id);
  await pasteOver(
    area,
    `<style>p{}</style><script>window.hacked = 1</script>
     <h2 onclick="window.hacked = 1">Head</h2>
     <p>See <a href="javascript:alert(1)">bad</a> and <span style="font-weight:700">good</span> &lt;img src=x onerror="window.hacked=1"&gt;</p>
     <img src="x" onerror="window.hacked = 1"><iframe src="https://evil.example"></iframe>
     <div data-part="1-0">A forged box</div>
     <ul><li>item</li></ul>`,
  );
  await save();
  assert.deepEqual(await saved(id), [
    { type: "heading", attrs: { level: 2 }, content: [text("Head")] },
    p(text("See bad and "), text("good", bold), text(' <img src=x onerror="window.hacked=1">')),
    { type: "bulletList", content: [li(p(text("item")))] },
  ]);
  assert.equal(await page.evaluate(() => window.hacked), undefined);
});

test("a save over somebody else's newer version is refused, and leaving asks first", async () => {
  const { page } = env;
  const { id } = await makePost("shared", [p(text("mine"))]);
  await open(id);
  await env.api("PUT", `posts/${id}`, {
    translations: [{ locale: "en", title: "Theirs", slug: "shared", body: { type: "doc", content: [] } }],
  });
  await page.getByLabel("Title", { exact: true }).first().fill("Mine");
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("alert").getByText("The post changed.").waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).translations[0].title, "Theirs");

  const asked = page.waitForEvent("dialog").then((dialog) => dialog.accept());
  await page.getByRole("link", { name: "← Posts" }).click();
  await asked;
  await page.getByRole("link", { name: "Theirs" }).waitFor();
});

test("several photos and a video go into the text, and a photo becomes the cover", async () => {
  const { page } = env;
  const { id } = await makePost("media", [p(text("Look:"))]);
  const area = await open(id);
  await area.click();
  await page.getByRole("button", { name: "Photos", exact: true }).click();
  const buffer = await browserJpeg(page);
  const file = (name) => ({ name, mimeType: "image/jpeg", buffer });
  await page.getByLabel("Upload from this device").setInputFiles([file("one.jpg"), file("two.jpg")]);
  await page.getByRole("button", { name: "2, two.jpg", pressed: true }).waitFor();
  await page.getByRole("button", { name: "Use chosen photos" }).click();
  await page.keyboard.type("And a film:");
  await page.getByRole("button", { name: "Video or audio" }).click();
  await page.getByLabel("Address of the video or audio").fill("https://example.com/film");
  await page.getByRole("button", { name: "Add player" }).click();
  await page.getByRole("alert").getByText("YouTube").waitFor();
  await page.getByLabel("Address of the video or audio").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Add player" }).click();
  await area.locator("[data-part]").first().click();
  await page.getByLabel("Describe this photo").fill("A red square");
  await page.getByRole("button", { name: "Choose cover photo" }).click();
  await page.getByRole("button", { name: "two.jpg" }).click();
  await page.getByRole("button", { name: "Use chosen photos" }).click();
  await save();

  const { items } = await env.api("GET", "media");
  const idOf = (name) => items.find((m) => m.filename === name).id;
  const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } };
  const photo = (name, attrs) => ({ type: "image", attrs: { mediaId: idOf(name), ...attrs } });
  assert.deepEqual(await saved(id), [
    p(text("Look:")),
    photo("one.jpg", { alt: "A red square" }),
    photo("two.jpg"),
    p(text("And a film:")),
    film,
  ]);
  assert.equal((await env.api("GET", `posts/${id}`)).coverMediaId, idOf("two.jpg"));

  // Opened again: the photos show their pictures, and one can be taken out.
  await open(id);
  await area.locator("[data-part] img").nth(1).click();
  await page.getByRole("button", { name: "Remove this part" }).click();
  await page.getByRole("button", { name: "Remove cover photo" }).click();
  await save();
  assert.deepEqual(await saved(id), [
    p(text("Look:")),
    photo("one.jpg", { alt: "A red square" }),
    p(text("And a film:")),
    film,
  ]);
  assert.equal((await env.api("GET", `posts/${id}`)).coverMediaId, null);
});

test("a player added from inside code goes below it, and the person can write on after it", async () => {
  const { page } = env;
  const code = { type: "codeBlock", attrs: { language: null }, content: [text("a();")] };
  const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } };
  const { id } = await makePost("below", [code]);
  const area = await open(id);
  await area.getByText("a();").click();
  await page.getByRole("button", { name: "Video or audio" }).click();
  await page.getByLabel("Address of the video or audio").fill("https://youtu.be/dQw4w9WgXcQ");
  await page.getByRole("button", { name: "Add player" }).click();
  await save();
  assert.deepEqual(await saved(id), [code, film]);

  await open(id);
  await area.locator("p").last().click();
  await page.keyboard.type("After the film");
  await save();
  assert.deepEqual(await saved(id), [code, film, p(text("After the film"))]);
});

test("a visitor plays a video in a post; nothing is asked of the other site before the click", async () => {
  const { page } = env;
  const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } };
  await env.useStarterTheme();
  const { id } = await makePost("film", [p(text("Watch:")), film]);
  await open(id);
  await page.getByRole("button", { name: "Publish" }).click();
  await page.getByText("The post is live.").waitFor();
  const asked = [];
  await page.route("https://www.youtube-nocookie.com/**", (route) => {
    asked.push(route.request().url());
    return route.fulfill({ contentType: "text/html", body: "<p>The film</p>" });
  });
  await page.goto(`${env.origin}/en/film/`);
  const play = page.getByRole("button", { name: "Play the video" });
  await play.waitFor();
  assert.deepEqual(asked, []);
  await play.click();
  await page.frameLocator("iframe").getByText("The film").waitFor();
  assert.equal(asked.length, 1);
});

test("a person chooses the category and tags of a post, and takes one out again", async () => {
  const { page } = env;
  const term = (name, slug) => ({ translations: [{ locale: "en", name, slug }] });
  const trips = await env.api("POST", "categories", term("Trips", "trips"));
  const asia = await env.api("POST", "categories", { ...term("Asia", "asia"), parentId: trips.id });
  const food = await env.api("POST", "tags", term("Food", "food"));
  const walks = await env.api("POST", "tags", term("Walks", "walks"));
  const { id } = await makePost("topics", [p(text("A walk"))]);
  await open(id);
  await page.getByRole("combobox", { name: "Category" }).selectOption({ label: "Trips / Asia" });
  await page.getByLabel("Food").check();
  await page.getByLabel("Walks").check();
  await save();
  const post = await env.api("GET", `posts/${id}`);
  assert.equal(post.categoryId, asia.id);
  assert.deepEqual(new Set(post.tagIds), new Set([food.id, walks.id]));

  await open(id);
  await page.getByLabel("Food").uncheck();
  await page.getByRole("combobox", { name: "Category" }).selectOption({ label: "None" });
  await save();
  const after = await env.api("GET", `posts/${id}`);
  assert.deepEqual([after.categoryId, after.tagIds], [null, [walks.id]]);
});

test("two quick changes of the topics of a post both count", async () => {
  const { page } = env;
  const category = { translations: [{ locale: "en", name: "Quick", slug: "quick" }] };
  const { id: categoryId } = await env.api("POST", "categories", category);
  const names = ["Red", "Blue"];
  const tags = [];
  for (const name of names)
    tags.push(
      await env.api("POST", "tags", { translations: [{ locale: "en", name, slug: name.toLowerCase() }] }),
    );
  const { id } = await makePost("quick-topics", [p(text("Quick"))]);
  await open(id);
  await page.getByLabel("Blue").waitFor();
  // In one task, so the screen is not drawn again in between: as on a slow computer.
  await page.getByRole("region", { name: "Category and tags" }).evaluate((section, value) => {
    const select = section.querySelector("select");
    select.value = value;
    select.dispatchEvent(new Event("change"));
    for (const label of section.querySelectorAll("fieldset label"))
      if (/Red|Blue/.test(label.textContent)) label.click();
  }, categoryId);
  await save();
  const post = await env.api("GET", `posts/${id}`);
  assert.equal(post.categoryId, categoryId);
  assert.deepEqual(new Set(post.tagIds), new Set(tags.map((tag) => tag.id)));
});

test("a post gets a time to go live by itself, and can go back to draft", async () => {
  const { page } = env;
  const { id } = await makePost("tomorrow", [p(text("Soon"))]);
  await open(id);
  await page.getByText("Publish later").click();
  await page.getByLabel("Day and time").fill("2020-01-01T09:00");
  await page.getByLabel("Day and time").press("Enter");
  await page.getByText("Choose a day and time that has not passed.").waitFor();

  await page.getByLabel("Day and time").fill("2100-05-01T09:30");
  await page.getByRole("button", { name: "Publish at this time" }).click();
  await page.getByText("The post goes live by itself at that time.").waitFor();
  const { status, publishAt } = await env.api("GET", `posts/${id}`);
  const chosen = await page.evaluate(() => new Date("2100-05-01T09:30").toISOString());
  assert.deepEqual([status, publishAt], ["scheduled", chosen]);
  await page.getByText("State: Scheduled, goes live").waitFor();

  await page.getByRole("button", { name: "Back to draft" }).click();
  await page.getByText("The post is a draft again.").waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).publishAt, null);
});

test("a post goes to the trash and comes back with its last words", async () => {
  const { page } = env;
  const { id } = await makePost("bin", [p(text("Keep"))]);
  await open(id);
  await page.getByLabel("Title", { exact: true }).first().fill("Last title");
  await page.getByRole("button", { name: "Move to trash" }).click();
  const row = page.getByRole("listitem", { name: "Last title" });
  await row.getByRole("button", { name: "Put back" }).click();
  await page.getByText("Back in your posts: Last title").waitFor();
  assert.equal(await row.count(), 0);
  assert.equal((await env.api("GET", `posts/${id}`)).trashedAt, null);
});

test("deleting a post for good asks first", async () => {
  const { page } = env;
  const { id } = await makePost("gone", [p(text("Bye"))]);
  await env.api("POST", `posts/${id}/trash`);
  await page.goto(`${env.origin}/admin/posts`);
  await page.getByRole("link", { name: "Trash" }).click();
  const row = page.getByRole("listitem", { name: "Post gone" });
  page.once("dialog", (dialog) => dialog.dismiss());
  await row.getByRole("button", { name: "Delete for good" }).click();
  await env.api("GET", `posts/${id}`);
  page.once("dialog", (dialog) => dialog.accept());
  await row.getByRole("button", { name: "Delete for good" }).click();
  await page.getByText("Deleted for good: Post gone").waitFor();
  await assert.rejects(env.api("GET", `posts/${id}`), /404/);
});

test("words typed while the post is being saved stop it from going to the trash", async () => {
  const { page } = env;
  const { id } = await makePost("typing", [p(text("Here"))]);
  await open(id);
  const title = page.getByLabel("Title", { exact: true }).first();
  await title.fill("Saved title");
  await page.route(`**/posts/${id}`, async (route) => {
    if (route.request().method() === "PUT") await title.fill("Newer title");
    await route.continue();
  });
  await page.getByRole("button", { name: "Move to trash" }).click();
  await page.getByText("The text changed while it was being saved.").waitFor();
  assert.equal(await title.inputValue(), "Newer title");
  assert.equal((await env.api("GET", `posts/${id}`)).trashedAt, null);
  await page.unroute(`**/posts/${id}`);
  await save();
});

test("a trash longer than one screen is not called empty too early", async () => {
  const { page } = env;
  const first = await makePost("only", [p(text("One"))]);
  await env.api("POST", `posts/${first.id}/trash`);
  await page.route("**/posts?limit=50&trashed=true", async (route) => {
    const response = await route.fetch();
    await route.fulfill({ response, json: { ...(await response.json()), nextCursor: "more" } });
  });
  await page.goto(`${env.origin}/admin/posts/trash`);
  await page.getByRole("button", { name: "Put back: Post only" }).click();
  await page.getByText("More posts wait in the trash.").waitFor();
  await page.unroute("**/posts?limit=50&trashed=true");
});

test("an older version of a post comes back, and so does the newer one", async () => {
  const { page } = env;
  const { id } = await makePost("versions", [p(text("First words"))]);
  const area = await open(id);
  await area.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Second words");
  await page.getByText("Older versions").click();
  await page.getByText("No older versions yet.").waitFor();
  await save();
  const versions = page.getByRole("button", { name: "Bring back" });
  await versions.first().click();
  await page.getByText("The older version is back.").waitFor();
  await area.getByText("First words").waitFor();
  assert.deepEqual(await saved(id), [p(text("First words"))]);

  await versions.nth(1).waitFor();
  await versions.first().click();
  await area.getByText("Second words").waitFor();
  assert.deepEqual(await saved(id), [p(text("Second words"))]);
});

test("an older version never replaces somebody else's newer save", async () => {
  const { page } = env;
  const { id } = await makePost("overtaken", [p(text("First"))]);
  const { translations } = await env.api("GET", `posts/${id}`);
  const saveAs = (words) =>
    env.api("PUT", `posts/${id}`, {
      translations: [{ ...translations[0], body: { type: "doc", content: [p(text(words))] } }],
    });
  await saveAs("Second");
  await open(id);
  await page.getByText("Older versions").click();
  const back = page.getByRole("button", { name: "Bring back" }).first();
  await back.waitFor();
  await saveAs("Theirs");
  await back.click();
  await page.getByRole("alert").getByText("The post changed.").waitFor();
  assert.deepEqual(await saved(id), [p(text("Theirs"))]);
});

test("a version of a live post asks first, and the form waits while it comes back", async () => {
  const { page } = env;
  const { id } = await makePost("live-versions", [p(text("Old"))]);
  await env.api("POST", `posts/${id}/transition`, { to: "published" });
  const { translations } = await env.api("GET", `posts/${id}`);
  const newer = { ...translations[0], body: { type: "doc", content: [p(text("New"))] } };
  await env.api("PUT", `posts/${id}`, { translations: [newer] });
  const area = await open(id);
  await page.getByText("Older versions").click();
  const back = page.getByRole("button", { name: "Bring back" }).first();
  page.once("dialog", (dialog) => dialog.dismiss());
  await back.click();
  assert.deepEqual(await saved(id), [p(text("New"))]);

  const waits = () => page.locator("pw-post-edit form").evaluate((form) => form.inert);
  let waited = false;
  await page.route("**/restore?*", async (route) => {
    waited = await waits();
    await route.continue();
  });
  page.once("dialog", (dialog) => dialog.accept());
  await back.click();
  await area.getByText("Old").waitFor();
  assert.equal(waited, true);
  assert.equal(await waits(), false);
  assert.deepEqual(await saved(id), [p(text("Old"))]);
  await page.unroute("**/restore");
});
