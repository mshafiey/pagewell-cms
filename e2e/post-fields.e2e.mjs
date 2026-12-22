import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry, definePlugin } from "../packages/core/dist/plugins/index.js";
import { startSite } from "./site.mjs";

/** An app that adds one text, named `label`, to every post. */
const notes = (id, label) =>
  definePlugin({
    id,
    version: "1.0.0",
    requires: "^0.1.0",
    plan: "free",
    about: { name: label, what: "Notes on posts.", adds: "a note on posts.", icon: "grid" },
    permissions: [],
    setup(ctx) {
      ctx.postFields.add({
        label,
        description: "A short note.",
        schema: { safeParse: (data) => ({ success: true, data }) },
        fields: [{ key: "note", label: `${label} note`, kind: "text" }],
      });
    },
  });

let env;
before(async () => {
  env = await startSite({
    plugins: createPluginRegistry([notes("fixes", "Corrections"), notes("desk", "Desk")]),
  });
  await env.signedInSite();
  await env.api("PUT", "plugins/fixes", { on: true });
  await env.api("PUT", "plugins/desk", { on: true });
});
after(() => env?.close());

const field = (name) => env.page.getByLabel(name, { exact: true });

async function openFields(slug) {
  const translations = [{ locale: "en", title: slug, slug, body: { type: "doc", content: [] } }];
  const { id } = await env.api("POST", "posts", { translations });
  await env.page.goto(`${env.origin}/admin/posts/${id}/fields`);
  await field("Corrections note").waitFor();
  return `posts/${id}/plugin-fields`;
}

/** Presses the button of one app's box and waits for the server's answer. */
async function save(label) {
  const answer = env.page.waitForResponse((res) => res.request().method() === "PUT");
  await env.page.getByRole("button", { name: `Save ${label}`, exact: true }).click();
  return (await answer).status();
}

test("each app's box saves on its own, one after the other and again", async () => {
  const path = await openFields("own-saves");
  await field("Corrections note").fill("Date fixed.");
  assert.equal(await save("Corrections"), 200);
  await field("Desk note").fill("Call back.");
  assert.equal(await save("Desk"), 200);
  await field("Corrections note").fill("Date and name fixed.");
  assert.equal(await save("Corrections"), 200);
  await env.page.getByRole("status").getByText("Saved.").waitFor();
  assert.deepEqual(await env.api("GET", path), {
    fixes: { note: "Date and name fixed." },
    desk: { note: "Call back." },
  });
});

test("a save over somebody else's newer fields is refused and replaces nothing", async () => {
  const path = await openFields("shared-fields");
  await env.api("PUT", `${path}/fixes`, { note: "Theirs" });
  await field("Corrections note").fill("Mine");
  assert.equal(await save("Corrections"), 409);
  await env.page.getByRole("alert").getByText("The post changed.").waitFor();
  assert.deepEqual(await env.api("GET", path), { fixes: { note: "Theirs" } });
  assert.equal(await field("Corrections note").inputValue(), "Mine", "the typed words stay on the screen");

  await env.page.reload();
  await field("Corrections note").waitFor();
  assert.equal(await field("Corrections note").inputValue(), "Theirs");
});

test("a slow save of one post does not turn the next save to it", async () => {
  const second = await openFields("next-post");
  const first = await openFields("slow-post");
  let release;
  const held = new Promise((resolve) => {
    release = resolve;
  });
  await env.page.route(`**/${first}/*`, async (route) => {
    await held;
    await route.continue();
  });
  await field("Corrections note").fill("For the first");
  const slow = env.page.waitForResponse((res) => res.request().method() === "PUT");
  await env.page.getByRole("button", { name: "Save Corrections", exact: true }).click();

  // As the browser's Back button does: another post in the same screen.
  const loaded = env.page.waitForResponse((res) => res.url().endsWith(second));
  await env.page.evaluate(
    (url) => {
      history.pushState(null, "", url);
      dispatchEvent(new PopStateEvent("popstate"));
    },
    `/admin/${second.replace("plugin-fields", "fields")}`,
  );
  await loaded;
  release();
  await slow;

  await field("Corrections note").fill("For the second");
  assert.equal(await save("Corrections"), 200);
  assert.deepEqual(await env.api("GET", first), { fixes: { note: "For the first" } });
  assert.deepEqual(await env.api("GET", second), { fixes: { note: "For the second" } });
});
