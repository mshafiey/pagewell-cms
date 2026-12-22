import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createPluginRegistry } from "../packages/core/dist/plugins/index.js";
import { analytics } from "../plugins/analytics/dist/index.js";
import { startSite } from "./site.mjs";

const TOKEN = "0123456789abcdef0123456789abcdef";
const GOOGLE_SCRIPT = "https://www.googletagmanager.com/gtag/js?id=G-ABC123XYZ9";
const CLOUDFLARE_SCRIPT = "https://static.cloudflareinsights.com/beacon.min.js";
const COOKIE = "_ga=GA1.1.1.1; path=/";

const words = (locale, slug) => {
  const text = { type: "text", text: `Text of ${slug}` };
  const body = { type: "doc", content: [{ type: "paragraph", content: [text] }] };
  return { locale, title: slug, slug, summary: slug, body };
};

let env;
before(async () => {
  env = await startSite({ plugins: createPluginRegistry([analytics]) });
  await env.signedInSite();
  await env.useStarterTheme();
  const translations = [words("en", "hello"), words("fa", "hello")];
  const { id } = await env.api("POST", "posts", { translations });
  await env.api("POST", `posts/${id}/transition`, { to: "published" });
  await env.api("PUT", "plugins/analytics", { on: true });
});
after(() => env?.close());

/**
 * A new visitor for one test. Every request to another host is answered here and noted: nothing leaves the
 * machine. The page may complain about nothing, so a counter that the page's CSP blocks fails the test.
 */
async function newVisitor(t) {
  const context = await env.page.context().browser().newContext();
  t.after(() => context.close());
  const outside = [];
  const errors = [];
  await context.route(
    (url) => url.origin !== env.origin,
    (route) => {
      outside.push(route.request().url());
      return route.fulfill({ contentType: "text/javascript", body: `document.cookie = "${COOKIE}";` });
    },
  );
  const page = await context.newPage();
  page.on("console", (message) => message.type() === "error" && errors.push(message.text()));
  page.on("pageerror", (error) => errors.push(error.message));
  const open = (path) => page.goto(`${env.origin}${path}`, { waitUntil: "networkidle" });
  const button = (name) => page.getByRole("button", { name, exact: true });
  return { page, outside, errors, open, button };
}

const useCounter = (settings) => env.api("PUT", "plugins/analytics/settings", settings);
const useGoogle = () => useCounter({ provider: "ga4", measurementId: "G-ABC123XYZ9" });

test("on without a counter, a live page asks nothing and sends nothing", async (t) => {
  const { outside, open, button } = await newVisitor(t);
  await open("/en/hello/");
  assert.equal(await button("Yes, allow").count(), 0);
  assert.deepEqual(outside, []);
});

test("the owner sets the Cloudflare counter in the admin, and it is on live pages only", async (t) => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/apps/analytics/settings`);
  await page.getByLabel("Counter").selectOption("cloudflare");
  await page.getByLabel("Cloudflare site token").fill(TOKEN);
  await page.getByRole("button", { name: "Save", exact: true }).click();
  await page.getByRole("status").getByText("Saved").waitFor();
  assert.equal(await page.locator(`script[src="${CLOUDFLARE_SCRIPT}"]`).count(), 0, "not in the admin");

  const { outside, errors, open, page: live } = await newVisitor(t);
  await open("/en/hello/");
  assert.deepEqual(outside, [CLOUDFLARE_SCRIPT]);
  const token = await live.locator("script[data-cf-beacon]").getAttribute("data-cf-beacon");
  assert.deepEqual(JSON.parse(token), { token: TOKEN });
  assert.deepEqual(errors, []);
});

test("a preview of a draft has no counter", async (t) => {
  await useGoogle();
  const { id } = await env.api("POST", "posts", { translations: [words("en", "waiting")] });
  const link = { kind: "post", id, locale: "en" };
  const { path } = await env.api("POST", "preview-links", link);
  const { page, outside, open, button } = await newVisitor(t);
  await open(path);
  await page.getByText("Text of waiting").waitFor();
  assert.equal(await page.locator("script[data-measurement-id]").count(), 0);
  assert.equal(await button("Yes, allow").count(), 0);
  assert.deepEqual(outside, []);
});

test("nothing of Google loads before a yes; a later no stops it and deletes its cookies", async (t) => {
  await useGoogle();
  const { page, outside, errors, open, button } = await newVisitor(t);
  await open("/en/hello/");
  await button("Yes, allow").waitFor();
  assert.equal(await button("Google Analytics: change my answer").count(), 0, "not before an answer");
  assert.deepEqual(outside, []);
  assert.equal(await page.evaluate(() => document.cookie), "");

  await button("Yes, allow").click();
  await page.waitForFunction(() => document.cookie.includes("_ga="));
  assert.deepEqual(outside, [GOOGLE_SCRIPT]);
  await open("/en/hello/");
  assert.equal(await button("Yes, allow").count(), 0, "asked only once");
  assert.equal(outside.length, 2);

  await button("Google Analytics: change my answer").click();
  await Promise.all([page.waitForEvent("load"), button("No, do not allow").click()]);
  await open("/en/hello/");
  assert.equal(outside.length, 2, "nothing more from Google");
  assert.equal(await page.evaluate(() => document.cookie), "");
  assert.equal(await button("Yes, allow").count(), 0, "the no is remembered");
  assert.deepEqual(errors, []);
});

test("a no in one tab stops Google in the other", async (t) => {
  await useGoogle();
  const { page, outside, open, button } = await newVisitor(t);
  await open("/en/hello/");
  const second = await page.context().newPage();
  await second.goto(`${env.origin}/en/hello/`, { waitUntil: "networkidle" });
  await button("Yes, allow").click();
  await page.waitForFunction(() => document.cookie.includes("_ga="));
  await second.waitForFunction(() => document.cookie.includes("_ga="));
  assert.equal(await second.getByRole("button", { name: "Yes, allow", exact: true }).count(), 0);

  await second.getByRole("button", { name: "Google Analytics: change my answer" }).click();
  const reloaded = page.waitForEvent("load");
  await second.getByRole("button", { name: "No, do not allow", exact: true }).click();
  await reloaded;
  const before = outside.length;
  await open("/en/hello/");
  assert.equal(outside.length, before, "nothing more from Google");
  assert.equal(await page.evaluate(() => document.cookie), "");
});

test("a no deletes Google's cookies also when the earlier yes was forgotten", async (t) => {
  await useGoogle();
  const { page, outside, open, button } = await newVisitor(t);
  await open("/en/hello/");
  await page.context().addCookies([{ name: "_ga", value: "1", url: env.origin }]);
  await button("No, do not allow").click();
  assert.equal(await page.evaluate(() => document.cookie), "");
  assert.deepEqual(outside, []);
});

test("a right-to-left page asks in its own language", async (t) => {
  await useGoogle();
  const { page, outside, open, button } = await newVisitor(t);
  await page.setViewportSize({ width: 360, height: 700 });
  await open("/fa/hello/");
  await button("نه، اجازه نمی‌دهم").click();
  await button("گوگل آنالیتیکس: تغییر پاسخ من").waitFor();
  assert.deepEqual(outside, []);
});
