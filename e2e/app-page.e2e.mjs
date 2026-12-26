// A page an app draws itself inside the admin's frame (ADR 0102), with the admin at its own address.
import assert from "node:assert/strict";
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { after, before, test } from "node:test";
import { createPluginRegistry } from "../packages/core/dist/plugins/index.js";
import { startSite } from "./site.mjs";

const SCRIPT = `export function open(host, call) {
  let typed = false;
  const title = document.createElement("h1");
  title.textContent = call.item ? "Order " + call.item : "Orders";
  const link = document.createElement("a");
  link.href = call.admin + "apps/shop/orders/7";
  link.textContent = "Open order 7";
  const save = document.createElement("button");
  save.textContent = "Save";
  save.onclick = () => { call.keep("8"); typed = false; title.textContent = "Saved as 8"; };
  const late = document.createElement("button");
  late.textContent = "Later";
  late.onclick = () => setTimeout(() => { call.go("/media"); call.title("Too late"); window.wentLate = true; }, 300);
  const input = document.createElement("input");
  input.setAttribute("aria-label", "Words");
  input.oninput = () => { typed = true; };
  host.append(title, link, input, save, late);
  call.title("Shop: " + title.textContent);
  return { unsaved: () => typed };
}`;
const page = { group: "content", script: "main.js", style: "main.css" };
const shop = {
  ...{ id: "shop", version: "0.1.0", requires: "^0.1.0", plan: "free", permissions: [] },
  about: { name: "Shop", what: "A test shop.", adds: "orders.", icon: "grid" },
  setup(ctx) {
    ctx.admin.page({
      ...page,
      name: "orders",
      label: "Orders",
      icon: "tag",
      phone: true,
      create: "New order",
    });
    ctx.admin.counter({
      ...{ name: "new", one: "new order", many: "new orders", page: "orders", permission: "posts:read" },
      count: () => 2,
    });
    ctx.admin.page({ ...page, name: "gone", label: "Gone", icon: "tag", group: "site", script: "gone.js" });
  },
};

let env;
let files;
before(async () => {
  files = await mkdtemp(join(tmpdir(), "pw-app-page-"));
  await mkdir(join(files, "app-pages/shop"), { recursive: true });
  await writeFile(join(files, "app-pages/shop/main.js"), SCRIPT);
  await writeFile(join(files, "app-pages/shop/main.css"), "h1 { color: rgb(1, 2, 3); }");
  const assetsDir = [files, join(import.meta.dirname, "../packages/assets/site")];
  env = await startSite({ plugins: createPluginRegistry([shop]) }, { ownAdminAddress: true, assetsDir });
  await env.signedInSite();
  await env.api("PUT", "plugins/shop", { on: true });
});
after(async () => {
  await env?.close();
  await rm(files, { recursive: true, force: true });
});

const heading = (name) => env.page.getByRole("heading", { name, level: 1, exact: true }).waitFor();
const menu = () => env.page.getByRole("navigation", { name: "Main" });

test("the page opens from the menu, with its look, and the menu stays the same", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/posts`);
  await heading("Posts");
  await menu().getByRole("link", { name: "Orders", exact: true }).waitFor();
  const lines = () => menu().getByRole("link").allTextContents();
  const before = await lines();
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await menu().getByRole("link", { name: "Orders", exact: true }).click();
  await heading("Orders");
  assert.deepEqual(await lines(), before);
  assert.equal(await page.evaluate(() => window.sameDocument), true, "the admin was not loaded again");
  assert.equal(await page.title(), "Shop: Orders");
  const color = await page.locator("pw-app-page h1").evaluate((el) => getComputedStyle(el).color);
  assert.equal(color, "rgb(1, 2, 3)");
});

test("a link in the page, a reload and the way back open the right screen", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/apps/shop/orders`);
  await page.evaluate(() => Object.assign(window, { sameDocument: true }));
  await page.getByRole("link", { name: "Open order 7" }).click();
  await heading("Order 7");
  assert.equal(await page.evaluate(() => window.sameDocument), true);
  await page.goBack();
  await heading("Orders");
  await page.goto(`${origin}/apps/shop/orders?item=7`);
  await heading("Orders");
  await page.goto(`${origin}/apps/shop/orders/7`);
  await heading("Order 7");
});

test("unsaved words are asked about, and a kept page changes only its address", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/apps/shop/orders/new`);
  await heading("Order new");
  await page.getByLabel("Words").fill("Two chairs");
  page.once("dialog", (dialog) => dialog.dismiss());
  await menu().getByRole("link", { name: "Photos", exact: true }).click();
  await heading("Order new");
  await page.getByRole("button", { name: "Save" }).click();
  await heading("Saved as 8");
  await page.waitForURL(`${origin}/apps/shop/orders/8`);
  await heading("Saved as 8");
  await menu().getByRole("link", { name: "Photos", exact: true }).click();
  await heading("Photos");
});

test("a page the person left cannot move them or rename the tab", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/apps/shop/orders`);
  await page.getByRole("button", { name: "Later" }).click();
  await page.getByRole("link", { name: "Open order 7" }).click();
  await heading("Order 7");
  await page.waitForFunction(() => window.wentLate);
  assert.equal(page.url(), `${origin}/apps/shop/orders/7`);
  assert.equal(await page.title(), "Shop: Order 7");
});

test("on paper only the page is there, in light colours", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/apps/shop/orders`);
  await heading("Orders");
  const theme = (mode) => page.evaluate((m) => document.documentElement.setAttribute("data-theme", m), mode);
  const ground = () =>
    page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--surface").trim());
  await theme("dark");
  const dark = await ground();
  for (const width of [1280, 390]) {
    await page.setViewportSize({ width, height: 800 });
    await page.emulateMedia({ media: "print" });
    await heading("Orders");
    assert.notEqual(await ground(), dark);
    const around = page.locator("pw-shell > *:visible, pw-shell .page > *:visible");
    assert.deepEqual(await around.evaluateAll((all) => all.map((el) => el.localName)), ["div", "main"]);
    await page.emulateMedia({ media: null });
  }
  await theme("light");
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("the first screen says what waits in the app, and a press opens the page", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/`);
  await page.getByRole("link", { name: "2 new orders" }).click();
  await heading("Orders");
});

test("a phone has the app's tab and its + button", async () => {
  const { page, origin } = env;
  await page.setViewportSize({ width: 390, height: 800 });
  await page.goto(`${origin}/`);
  const bar = page.getByRole("navigation", { name: "Tabs" });
  await bar.getByRole("link", { name: "Orders", exact: true }).click();
  await heading("Orders");
  assert.equal(await bar.getByRole("link", { name: "Posts" }).count(), 0);
  await bar.getByRole("link", { name: "New order" }).click();
  await heading("Order new");
  await bar.getByRole("button", { name: "Menu" }).click();
  await page.getByRole("dialog").getByRole("link", { name: "Posts", exact: true }).click();
  await heading("Posts");
  await page.setViewportSize({ width: 1280, height: 800 });
});

test("a script that does not load says so, and a signed-out person signs in first", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/apps/shop/gone`);
  await page.getByText("This page did not load").waitFor();
  await page.context().clearCookies();
  await page.goto(`${origin}/apps/shop/orders`);
  await page.getByRole("button", { name: "Sign in", exact: true }).waitFor();
});
