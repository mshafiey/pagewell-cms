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

const openHistory = () => env.page.getByRole("button", { name: "History" }).click();
const goBack = () => env.page.getByRole("button", { name: "Go back to this" });
const restored = () => env.page.waitForResponse((r) => r.url().includes("/restore"));

test("an older version of a post comes back, and so does the newer one", async () => {
  const { page } = env;
  const { id } = await makePost("versions", [p(text("First words"))]);
  const area = await open(id);
  await area.click();
  await page.keyboard.press("ControlOrMeta+a");
  await page.keyboard.type("Second words");
  await save();
  await openHistory();
  await goBack().first().click();
  await area.getByText("First words").waitFor();
  assert.deepEqual(await saved(id), [p(text("First words"))]);

  await openHistory();
  await goBack().nth(1).waitFor();
  await goBack().first().click();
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
  await openHistory();
  await goBack().first().waitFor();
  await saveAs("Theirs");
  const answered = restored();
  await goBack().first().click();
  assert.equal((await answered).status(), 409);
  await page
    .getByText(/changed this post|Somebody|changed/)
    .first()
    .waitFor();
  assert.deepEqual(await saved(id), [p(text("Theirs"))]);
});
