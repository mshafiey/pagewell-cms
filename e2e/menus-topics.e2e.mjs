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

test("the owner makes a category under another one and a tag, renames one and deletes one", async () => {
  const { page } = env;
  await open("Categories and tags");
  await button("New category").click();
  await button("Save the category").click();
  await page.getByText("Give it a name.").waitFor();
  await page.getByRole("group", { name: "English" }).getByLabel("Name").fill("Trips");
  await page.getByRole("group", { name: "Persian" }).getByLabel("Name").fill("سفر");
  await button("Save the category").click();
  await status("“Trips” is saved.");

  await button("New category").click();
  await page.getByRole("group", { name: "English" }).getByLabel("Name").fill("City Trips");
  await page.getByLabel("Under").selectOption({ label: "Trips" });
  await button("Save the category").click();
  await page.getByRole("listitem", { name: "Trips / City Trips" }).waitFor();
  const [trips, city] = await env
    .api("GET", "categories")
    .then((all) => all.sort((a) => (a.parentId ? 1 : -1)));
  assert.deepEqual(trips.translations.map((t) => t.slug).sort(), ["trips", "سفر"].sort());
  assert.equal(city.parentId, trips.id);

  await button("New tag").click();
  await page.getByRole("group", { name: "English" }).getByLabel("Name").fill("Summer");
  await button("Save the tag").click();
  await status("“Summer” is saved.");
  await button("Change Summer").click();
  await page.getByRole("group", { name: "English" }).getByLabel("Name").fill("Winter");
  await button("Save the tag").click();
  await button("New category").click();
  const half = page.getByRole("group", { name: "English" }).getByLabel("Name");
  await half.fill("Half typed");
  await button("Delete Winter").click();
  await button("Yes, delete it").click();
  await status("“Winter” is deleted.");
  assert.deepEqual(await env.api("GET", "tags"), []);
  assert.equal(await half.inputValue(), "Half typed", "a delete in the other list keeps the words");
  await half.fill("");
  await button("Cancel").click();

  await button("Change Trips / City Trips").click();
  await half.fill("Town Trips");
  const translations = [{ locale: "en", name: "Big City Trips", slug: "city-trips" }];
  await env.api("PUT", `categories/${city.id}`, { translations, parentId: trips.id });
  await button("Save the category").click();
  await page.getByRole("alert").getByText("somebody changed this").waitFor();
  await page.getByRole("listitem", { name: "Trips / Big City Trips" }).waitFor();
  assert.equal(await half.inputValue(), "Town Trips");
  await button("Save the category").click();
  await status("“Town Trips” is saved.");

  await button("Delete Trips").click();
  await button("Yes, delete it").click();
  await page.getByRole("alert").getByText("Delete or move the subcategories first").waitFor();
});

test("the owner puts links in the menu in two levels, and visitors see them", async () => {
  const { page } = env;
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

test("an old address sends visitors to another page until the owner removes it", async () => {
  const { page } = env;
  const visit = (path) => page.request.get(`${env.origin}${path}`, { maxRedirects: 0 });
  await open("Old addresses");
  await page.getByLabel("Old address").fill("https://old.example.com/fa/%D8%B3%D9%81%D8%B1");
  await page.getByLabel("New address").fill("https://example.com/");
  await button("Save").click();
  await page.getByText("Write an address on this website that starts with /").waitFor();
  await page.getByLabel("New address").fill("/fa/");
  await button("Save").click();
  await status("Saved. The old address works now.");
  assert.equal((await visit("/fa/%D8%B3%D9%81%D8%B1/")).headers().location, "/fa/");

  await button("Change /fa/سفر/").click();
  await page.getByRole("heading", { name: "Send it somewhere else" }).waitFor();
  await page.getByLabel("New address").fill("/en/");
  await button("Save").click();
  await status("Saved. The old address works now.");
  assert.equal((await visit("/fa/%D8%B3%D9%81%D8%B1/")).headers().location, "/en/");

  await button("Remove /fa/سفر/").click();
  await button("Yes, remove it").click();
  await status("The old address is removed.");
  assert.equal((await visit("/fa/%D8%B3%D9%81%D8%B1/")).status(), 404);
});
