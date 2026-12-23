import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { p, postHelpers, text } from "./posts.mjs";
import { browserJpeg, startSite } from "./site.mjs";

let env, makePost, open, saved, save;
before(async () => {
  env = await startSite();
  ({ makePost, open, saved, save } = postHelpers(env));
  await env.signedInSite();
});
after(() => env?.close());

const li = (...content) => ({ type: "listItem", content });
const bold = { type: "bold" };
const link = { type: "link", attrs: { href: "https://example.com/a" } };

/** Every kind of text and part a post may hold. */
const FULL = [
  { type: "heading", attrs: { level: 2 }, content: [text("Title "), text("two", { type: "italic" })] },
  p(text("Plain, "), text("bold link", link, bold), { type: "hardBreak" }, text("next line")),
  { type: "paragraph" },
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
  await page.getByRole("link", { name: "New post" }).click();
  await page.getByLabel("Title", { exact: true }).first().fill("Our first news");
  const area = page.getByLabel("Post body");
  await area.click();
  await page.keyboard.type("Good morning");
  await page.keyboard.press("Enter");
  await page.getByRole("button", { name: "Heading", exact: true }).click();
  await page.keyboard.type("Today");
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Unpublish" }).waitFor();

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
  const place = async () => {
    await area.getByText("words").click();
    await page.keyboard.press("End");
    await page.waitForTimeout(100); // the editor hears of a new selection a moment later
  };
  const answer = (words) => page.once("dialog", (dialog) => dialog.accept(words));
  await area.click();
  await page.keyboard.press("ControlOrMeta+a");
  answer("javascript:alert(1)");
  await use("Link");
  assert.equal(await area.locator("a").count(), 0);
  answer("example.com/a");
  await use("Link");
  await place();
  await use("Bullet list");
  await save();
  assert.deepEqual(await saved(id), [{ type: "bulletList", content: [li(p(text("words", link)))] }]);
  await place();
  await use("Bullet list");
  await use("Quote");
  await save();
  assert.deepEqual(await saved(id), [{ type: "blockquote", content: [p(text("words", link))] }]);
  await place();
  answer("");
  await use("Link");
  await use("Quote");
  await save();
  assert.deepEqual(await saved(id), [p(text("words"))]);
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
    p(text("A forged box")),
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
  await page.getByRole("button", { name: "Save draft" }).click();
  await page.getByText("Somebody changed this post since you opened it.").first().waitFor();
  assert.equal((await env.api("GET", `posts/${id}`)).translations[0].title, "Theirs");

  const asked = page.waitForEvent("dialog").then((dialog) => dialog.accept());
  await page.getByRole("main").getByRole("link", { name: "Posts" }).click();
  await asked;
  await page.getByRole("link", { name: "Theirs" }).waitFor();
});

test("a photo and a video go into the text, and a photo becomes the cover", async () => {
  const { page } = env;
  const { id } = await makePost("media", [p(text("Look:"))]);
  const area = await open(id);
  await area.click();
  await page.keyboard.press("End");
  await page.getByRole("button", { name: "Add Photo" }).click();
  const buffer = await browserJpeg(page);
  await page.getByRole("dialog").getByRole("button", { name: "Upload" }).click();
  const upload = page.getByRole("dialog", { name: "Upload file" });
  await upload.getByLabel("Files").setInputFiles({ name: "one.jpg", mimeType: "image/jpeg", buffer });
  await upload.getByLabel("Describe the photo (English)").fill("Red square");
  await upload.getByRole("button", { name: "Upload" }).click();
  await area.locator(".pw-atom, img").first().waitFor();
  const answers = ["https://example.com/film", "https://youtu.be/dQw4w9WgXcQ"];
  const answer = (dialog) => dialog.accept(answers.shift());
  page.on("dialog", answer);
  await page.getByRole("button", { name: "Add Video or audio from another site" }).click();
  page.off("dialog", answer);
  await save();

  const [photo] = (await env.api("GET", "media")).items;
  const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } };
  const kept = (await saved(id)).filter((node) => node.type !== "paragraph" || node.content);
  assert.equal(kept[0].content[0].text, "Look:");
  assert.equal(kept.find((node) => node.type === "image").attrs.mediaId, photo.id);
  assert.deepEqual(
    kept.find((node) => node.type === "embed"),
    film,
  );
});

test("a visitor plays a video in a post; nothing is asked of the other site before the click", async () => {
  const { page } = env;
  const film = { type: "embed", attrs: { provider: "youtube", embedId: "dQw4w9WgXcQ" } };
  await env.useStarterTheme();
  const { id } = await makePost("film", [p(text("Watch:")), film]);
  await open(id);
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  await page.getByRole("button", { name: "Unpublish" }).waitFor();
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
  await page.getByRole("combobox", { name: "Category" }).selectOption(asia.id);
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("button", { name: "Walks" }).click();
  await save();
  const post = await env.api("GET", `posts/${id}`);
  assert.equal(post.categoryId, asia.id);
  assert.deepEqual(new Set(post.tagIds), new Set([food.id, walks.id]));

  await open(id);
  await page.getByRole("button", { name: "Food" }).click();
  await page.getByRole("combobox", { name: "Category" }).selectOption("");
  await save();
  const after = await env.api("GET", `posts/${id}`);
  assert.deepEqual([after.categoryId, after.tagIds], [null, [walks.id]]);
});

test("a post gets a time to go live by itself, and can go back to draft", async () => {
  const { page } = env;
  const { id } = await makePost("tomorrow", [p(text("Soon"))]);
  await open(id);
  const moved = () => page.waitForResponse((r) => r.url().endsWith("/transition") && r.ok());
  await page.getByLabel("Publish at").fill("2100-05-01T09:30");
  let answered = moved();
  await page.getByRole("button", { name: "Schedule", exact: true }).click();
  await answered;
  const { status, publishAt } = await env.api("GET", `posts/${id}`);
  const chosen = await page.evaluate(() => new Date("2100-05-01T09:30").toISOString());
  assert.deepEqual([status, publishAt], ["scheduled", chosen]);

  answered = moved();
  await page.getByRole("button", { name: "Back to draft" }).click();
  await answered;
  assert.equal((await env.api("GET", `posts/${id}`)).publishAt, null);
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
  await page.getByText("Not all of your words are saved yet.").waitFor();
  assert.equal(await title.inputValue(), "Newer title");
  assert.equal((await env.api("GET", `posts/${id}`)).trashedAt, null);
  await page.unroute(`**/posts/${id}`);
  await save();
});

test("a post somebody changed after it was opened is not published unseen", async () => {
  const { page } = env;
  const { id } = await makePost("unseen", [p(text("Seen"))]);
  await open(id);
  const { translations } = await env.api("GET", `posts/${id}`);
  await env.api("PUT", `posts/${id}`, { translations: [{ ...translations[0], title: "Theirs" }] });
  const answered = page.waitForResponse((r) => r.url().endsWith("/transition"));
  await page.getByRole("button", { name: "Publish", exact: true }).click();
  assert.equal((await answered).status(), 409);
  assert.equal((await env.api("GET", `posts/${id}`)).status, "draft");
});
