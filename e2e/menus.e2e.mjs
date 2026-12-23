import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  await env.useStarterTheme();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const status = (text) => env.page.getByRole("status").getByText(text).waitFor();
const live = async (path) => (await env.page.request.get(`${env.origin}${path}`)).text();
const labels = (items) => items.map((i) => [i.label, i.children.map((c) => c.label)]);
const menuOf = async (key, locale) =>
  (await env.api("GET", "menus")).find((m) => m.key === key && m.locale === locale);

async function open(screen) {
  await env.page.goto(`${env.origin}/admin/settings`);
  await env.page.getByRole("main").getByRole("link", { name: screen }).click();
}

test("the owner puts links in the menu in two levels, and visitors see them", async () => {
  const { page } = env;
  const translations = [{ locale: "en", name: "Trips", slug: "trips" }];
  await env.api("POST", "categories", { translations });
  await open("Menus");
  assert.deepEqual(labels((await menuOf("main", "en")).items), [
    ["Home", []],
    ["About", []],
  ]);
  await button("Add a link").click();
  const third = page.getByRole("listitem", { name: /^Link 3/ });
  await button("Save the menu").click();
  await third.getByText("Write the words visitors tap.").waitFor();
  await third.getByLabel("Opens").selectOption({ label: "Trips" });
  assert.equal(await third.getByLabel("Words in the menu").inputValue(), "Trips", "the words follow");
  await third.getByRole("button", { name: "Put it under the one above" }).click();

  await button("Add a link").click();
  const fourth = page.getByRole("listitem", { name: /^Link 4/ });
  await fourth.getByLabel("Address", { exact: true }).fill("example.com/shop");
  await fourth.getByLabel("Words in the menu").fill("Shop");
  await fourth.getByRole("button", { name: "Move up" }).click();
  await button("Save the menu").click();
  await status("Saved. Visitors see the menu now.");
  const { items } = await menuOf("main", "en");
  assert.deepEqual(labels(items), [
    ["Home", []],
    ["Shop", []],
    ["About", ["Trips"]],
  ]);
  assert.equal(items[1].target.href, "https://example.com/shop");
  assert.match(await live("/en/"), /https:\/\/example\.com\/shop/);
});

test("each language has its own menu, and one changed meanwhile is not overwritten unseen", async () => {
  const { page } = env;
  await open("Menus");
  await page.getByLabel("Language").selectOption("fa");
  await page.getByLabel("Words in the menu").first().fill("سرآغاز");
  const asked = page.waitForEvent("dialog").then((dialog) => dialog.dismiss());
  await page.getByRole("combobox", { name: /^Menu/ }).selectOption("footer");
  await asked;
  assert.equal(await page.getByRole("combobox", { name: /^Menu/ }).inputValue(), "main");

  const menu = await menuOf("main", "fa");
  await env.api("PUT", `menus/${menu.id}`, { items: menu.items.slice(0, 1) });
  await button("Save the menu").click();
  await page.getByRole("alert").getByText("somebody changed this menu").waitFor();
  assert.equal((await menuOf("main", "fa")).items.length, 1, "theirs is still live");
  await button("Save the menu").click();
  await status("Saved. Visitors see the menu now.");
  assert.equal((await menuOf("main", "fa")).items[0].label, "سرآغاز");
});
