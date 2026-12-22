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
  await page.getByText("This site has no photos yet.").waitFor();
  const buffer = await browserJpeg(page);
  await page.getByLabel("Upload photos or PDFs").setInputFiles({
    name: "beach 12:30.jpg",
    mimeType: "image/jpeg",
    buffer,
  });
  await page.getByText("beach 12-30.jpg").waitFor();
  const { items } = await env.api("GET", "media");
  assert.equal(items.length, 1);
  assert.deepEqual(items[0].variants, [480, 960]);
  const shown = await page.getByRole("listitem").locator("img").getAttribute("src");
  assert.match(shown, /-480\.jpg$/);
});
