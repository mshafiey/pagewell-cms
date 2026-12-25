// The admin at its own address (ADR 0100): 127.0.0.1 is the admin here, localhost the website.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { browserJpeg, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite({}, { ownAdminAddress: true });
  await env.signedInSite();
  await env.useStarterTheme();
});
after(() => env?.close());

test("an old admin address of the website opens the same screen at the new address", async () => {
  const { page, siteOrigin, origin } = env;
  await page.goto(`${siteOrigin}/admin/posts`);
  await page.getByRole("heading", { name: "Posts", level: 1 }).waitFor();
  assert.equal(page.url(), `${origin}/posts`);
});

test("the menu works at the root, and a screen opens again after a reload", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/`);
  await page.getByRole("link", { name: "Lists", exact: true }).click();
  await page.waitForURL(`${origin}/lists`);
  await page.reload();
  await page.getByRole("heading", { name: "Lists", level: 1 }).waitFor();
});

test("the MCP address is on the admin's address, and the live site on the website's", async () => {
  const { page, origin, siteOrigin } = env;
  await page.goto(`${origin}/connect-ai`);
  await page.getByText(`${origin}/mcp`).first().waitFor();
  const link = page.getByRole("link", { name: "View site" }).first();
  assert.equal(await link.getAttribute("href"), `${siteOrigin}/`);
});

test("the website shows its pages, and has no admin API and no session", async () => {
  const { page, siteOrigin } = env;
  assert.equal((await page.goto(`${siteOrigin}/en/`)).status(), 200);
  assert.equal((await page.request.get(`${siteOrigin}/api/admin/posts`)).status(), 404);
  assert.deepEqual(await page.context().cookies(siteOrigin), []);
});

test("a private preview of a draft shows its photo", async () => {
  const { page, origin } = env;
  const meta = { filename: "cover.jpg", mimeType: "image/jpeg", width: 1200, height: 800, alt: [] };
  const photo = await browserJpeg(page);
  const query = encodeURIComponent(JSON.stringify({ ...meta, size: photo.length }));
  const upload = await page.request.post(`${origin}/api/admin/media?meta=${query}`, {
    data: photo,
    headers: { origin, "content-type": "image/jpeg" },
  });
  assert.equal(upload.status(), 201, await upload.text());
  const body = { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] };
  const post = await env.api("POST", "posts", {
    coverMediaId: (await upload.json()).id,
    translations: [{ locale: "en", title: "With a photo", slug: "with-a-photo", body }],
  });
  const { path } = await env.api("POST", "preview-links", { kind: "post", id: post.id, locale: "en" });
  await page.goto(origin + path);
  const loaded = await page
    .locator("main img")
    .first()
    .evaluate((img) =>
      img.decode().then(
        () => true,
        () => false,
      ),
    );
  assert.equal(loaded, true);
});

test("the setup of an AI app starts and ends at the admin's address", async () => {
  const { page, origin } = env;
  const about = await (await page.request.get(`${origin}/.well-known/oauth-protected-resource`)).json();
  assert.equal(about.resource, `${origin}/mcp`);
  const callback = "http://localhost:9/callback";
  const app = await page.request.post(`${origin}/oauth/register`, {
    data: { client_name: "Test AI", redirect_uris: [callback] },
  });
  const query = new URLSearchParams({
    response_type: "code",
    client_id: (await app.json()).client_id,
    redirect_uri: callback,
    code_challenge: "a".repeat(43),
    code_challenge_method: "S256",
  });
  await page.goto(`${origin}/oauth/authorize?${query}`);
  await page.getByText("Test AI").first().waitFor();
});
