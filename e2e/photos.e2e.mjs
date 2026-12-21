import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

/** A 1000 × 600 JPEG drawn by the browser itself: a real photo file, wide enough for two copies. */
async function browserJpeg(page) {
  const bytes = await page.evaluate(async () => {
    const canvas = new OffscreenCanvas(1000, 600);
    const ctx = canvas.getContext("2d");
    const fill = ctx.createLinearGradient(0, 0, 1000, 600);
    fill.addColorStop(0, "#c33");
    fill.addColorStop(1, "#36c");
    ctx.fillStyle = fill;
    ctx.fillRect(0, 0, 1000, 600);
    for (let i = 0; i < 400; i++) {
      ctx.fillStyle = `hsl(${i * 37} 60% 50%)`;
      ctx.fillRect((i * 97) % 1000, (i * 53) % 600, 30, 20);
    }
    const blob = await canvas.convertToBlob({ type: "image/jpeg", quality: 0.95 });
    return [...new Uint8Array(await blob.arrayBuffer())];
  });
  return Buffer.from(bytes);
}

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
