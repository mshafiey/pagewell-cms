// The frame of the admin: the left menu, the floating menu of a phone, the account menu, light and dark,
// the home screen, and the filters of the posts.
import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const COMPUTER = { width: 1280, height: 900 };
const PHONE = { width: 390, height: 844 };
const makePost = (title, slug) =>
  env.api("POST", "posts", {
    translations: [
      {
        locale: "en",
        title,
        slug,
        body: { type: "doc", content: [{ type: "paragraph", content: [{ type: "text", text: "Hi" }] }] },
      },
    ],
  });

test("the menu names the site, marks the screen that is open and counts what waits", async () => {
  const { page } = env;
  const { id } = await makePost("Waiting story", "waiting-story");
  await env.api("POST", `posts/${id}/transition`, { to: "in_review", note: "Please read" });
  await page.setViewportSize(COMPUTER);
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "E2E site" }).waitFor();
  const main = page.getByRole("navigation", { name: "Main" });
  await main.getByRole("link", { name: "Approvals 1 waiting" }).waitFor();
  await page.getByRole("region", { name: "Waiting for you" }).getByText("1 waiting for your OK.").waitFor();
  await page.getByRole("region", { name: "Recent activity" }).getByText("Post created").first().waitFor();
  assert.equal(await main.getByRole("link", { name: "Your site" }).getAttribute("aria-current"), "page");
  await main.getByRole("link", { name: "Photos", exact: true }).click();
  await page.getByRole("heading", { name: "Photos", exact: true }).waitFor();
  assert.equal(await main.getByRole("link", { name: "Your site" }).getAttribute("aria-current"), null);
});

test("dark mode is remembered, and the account menu closes after a choice", async () => {
  const { page } = env;
  const theme = () => page.locator("html").getAttribute("data-theme");
  const account = page.getByRole("button", { name: `Account menu: ${OWNER.username}` });
  await page.setViewportSize(COMPUTER);
  await page.goto(`${env.origin}/admin/`);
  assert.equal(await theme(), "light");
  await account.click();
  await page.getByRole("button", { name: "Dark mode" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).waitFor({ state: "hidden" });
  await page.reload();
  await account.click();
  assert.equal(await theme(), "dark");
  await page.getByRole("button", { name: "Light mode" }).click();
  assert.equal(await theme(), "light");
});

test("a phone reaches every screen from the floating menu, and no screen is wider than the phone", async () => {
  const { page } = env;
  await page.setViewportSize(PHONE);
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("button", { name: "More" }).click();
  const sheet = page.getByRole("dialog", { name: "More" });
  await sheet.getByRole("link", { name: "Team" }).click();
  await page.getByRole("heading", { name: "Team", exact: true }).waitFor();
  await sheet.waitFor({ state: "hidden" });
  for (const path of [
    "",
    "approvals",
    "posts",
    "photos",
    "pages",
    "settings",
    "settings/people",
    "settings/menus",
    "account",
  ]) {
    await page.goto(`${env.origin}/admin/${path}`);
    await page.getByRole("heading", { level: 1 }).waitFor();
    const width = await page.evaluate(() => document.documentElement.scrollWidth);
    assert.ok(width <= PHONE.width, `/admin/${path} is ${width} wide`);
  }
  await page.getByRole("link", { name: "New post" }).click();
  await page.getByRole("heading", { name: "New post" }).waitFor({ state: "attached" });
  await page.setViewportSize(COMPUTER);
});

test("the posts list shows one state, and finds a post by its words", async () => {
  const { page } = env;
  await makePost("Painting in spring", "painting-in-spring");
  await page.goto(`${env.origin}/admin/posts`);
  const link = (name) => page.getByRole("main").getByRole("link", { name });
  await link("Waiting story").waitFor();
  await page.getByRole("tab", { name: /^Drafts/ }).click();
  await link("Waiting story").waitFor({ state: "detached" });
  await link("Painting in spring").waitFor();
  await page.getByRole("tab", { name: /^All/ }).click();
  await link("Waiting story").waitFor();
  await page.getByRole("searchbox").fill("painting");
  await link("Waiting story").waitFor({ state: "detached" });
  await link("Painting in spring").waitFor();
  await page.getByRole("searchbox").fill("nothing like this");
  await page
    .getByText(/^Nothing|No posts/)
    .first()
    .waitFor();
});

test("a list that cannot load never says that nothing waits", async () => {
  const { page } = env;
  await page.route("**/api/admin/approvals", (route) => route.fulfill({ status: 500, json: {} }));
  await page.goto(`${env.origin}/admin/`);
  const region = page.getByRole("region", { name: "Waiting for you" });
  await region.getByText("No drafts yet").or(region.getByText("last edited")).waitFor();
  assert.equal(await region.getByText("Nothing waits").count(), 0);
  await page.unroute("**/api/admin/approvals");
});

test("what waited for one person is gone from the screen when another signs in", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("region", { name: "Waiting for you" }).getByText("1 waiting for your OK.").waitFor();
  await page.getByText("Painting in spring").waitFor();
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByLabel("Email or username").fill(OWNER.username);
  await page.getByLabel("Password").fill(OWNER.password);
  // The next person: their own list does not answer yet.
  const me = { userId: "somebody-else", username: "sam.lee", email: null, role: "author" };
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: me }));
  await page.route("**/api/admin/approvals", () => {});
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Account menu: sam.lee" }).waitFor();
  await page.getByRole("region", { name: "Waiting for you" }).waitFor();
  assert.equal(await page.getByText("waiting for your OK").count(), 0);
  assert.equal(await page.getByRole("region", { name: "Recent activity" }).count(), 0);
  await page.unrouteAll({ behavior: "ignoreErrors" });
});

test("a busy server keeps the person in and says so, and Try again brings the menu back", async () => {
  const { page } = env;
  await page.setViewportSize(COMPUTER);
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ status: 503, json: {} }));
  await page.goto(`${env.origin}/admin/photos`);
  const note = page.getByRole("status").filter({ hasText: "The server is busy, try again." });
  await note.waitFor();
  assert.match(page.url(), /\/admin\/photos$/, "not sent to sign in");
  await page.unroute("**/api/admin/auth/me");
  await note.getByRole("button", { name: "Try again" }).click();
  await note.waitFor({ state: "detached" });
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();
  await page.getByRole("link", { name: "E2E site" }).waitFor();
});

test("the addresses of the first Pagewell still open their screens", async () => {
  const { page } = env;
  for (const [old, now] of [
    ["users", "settings/people"],
    ["taxonomy", "settings/categories"],
    ["redirects", "settings/old-addresses"],
    ["audit", "activity"],
    ["media", "photos"],
    ["designer", "edit"],
    ["pages/new", "edit"],
  ]) {
    await page.goto(`${env.origin}/admin/${old}`);
    await page.waitForURL(new RegExp(`/admin/${now}(\\?|$)`));
  }
});
