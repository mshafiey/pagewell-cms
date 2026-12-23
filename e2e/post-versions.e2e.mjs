import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { p, postHelpers, text } from "./posts.mjs";
import { startSite } from "./site.mjs";

let env, makePost, open, saved, save;
before(async () => {
  env = await startSite();
  ({ makePost, open, saved, save } = postHelpers(env));
  await env.signedInSite();
});
after(() => env?.close());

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
