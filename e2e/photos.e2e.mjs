import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { browserJpeg, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

test("a photo uploaded in the library gets its smaller copies made in the browser", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/photos`);
  await page.getByText("No photos yet").waitFor();
  const buffer = await browserJpeg(page);
  const file = (name) => ({ name, mimeType: "image/jpeg", buffer });
  const dialog = page.getByRole("dialog");
  await page.getByRole("button", { name: "Upload" }).click();
  await dialog.getByLabel("Files").setInputFiles(file("beach 12:30.jpg"));
  await dialog.getByLabel("Describe the photo (English)").fill("The beach");
  await dialog.getByRole("button", { name: "Upload" }).click();
  await dialog.waitFor({ state: "detached" });
  const { items } = await env.api("GET", "media");
  assert.deepEqual([items.length, items[0].variants, items[0].alt[0].alt], [1, [480, 960], "The beach"]);
  const shown = await page.getByRole("main").locator("img").first().getAttribute("src");
  assert.match(shown, /-480\.webp$/);

  await page.getByRole("button", { name: "Upload" }).click();
  await dialog.getByLabel("Files").setInputFiles([file("one.jpg"), file("two.jpg")]);
  await dialog.getByText("2 files.").waitFor();
  await dialog.getByRole("button", { name: "Upload" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal((await env.api("GET", "media")).items.length, 3);
});

test("a photo names what uses it, and the name opens it", async () => {
  const { page } = env;
  const [photo] = (await env.api("GET", "media")).items;
  const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };
  const { id } = await env.api("POST", "posts", {
    coverMediaId: photo.id,
    translations: [{ locale: "en", title: "Day at sea", slug: "day-at-sea", body }],
  });
  await page.goto(`${env.origin}/admin/photos`);
  await page.getByRole("main").getByRole("button", { name: photo.filename }).click();
  const used = page.getByRole("dialog").getByRole("region", { name: "Used in" });
  await used.getByRole("listitem").filter({ hasText: "Post" }).waitFor();
  await used.getByRole("link", { name: "Day at sea" }).click();
  await page.waitForURL(`**/admin/posts/${id}`);
  await page.getByRole("dialog").waitFor({ state: "detached" });
});
