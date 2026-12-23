import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const people = () => env.api("GET", "users").then(({ items }) => items);

/** A page of somebody else, who is not signed in. */
const otherBrowser = async () => (await env.page.context().browser().newContext()).newPage();

test("the owner invites a person, who chooses a password and sees only their screens", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/admin/settings`);
  await page.getByRole("main").getByRole("link", { name: /^Team/ }).click();
  await page.getByLabel("Name", { exact: true }).fill("Sam Lee");
  await page.getByLabel("Username").fill("S!");
  await button("Invite").click();
  await page.getByText("Use 3 to 32 small letters").waitFor();
  await page.getByLabel("Username").fill("sam.lee");
  await button("Invite").click();
  const inviteUrl = await page.getByRole("textbox", { name: "Link", exact: true }).inputValue();
  await button("Done").click();
  assert.equal((await people()).find((p) => p.username === "sam.lee").role, "author", "the least power");

  const guest = await otherBrowser();
  await guest.goto(inviteUrl);
  await guest.getByLabel("New password").fill("short");
  await guest.getByRole("button", { name: "Save and sign in" }).click();
  await guest.getByText("Use at least 12 characters", { exact: true }).waitFor();
  assert.equal(new URL(guest.url()).hash, "", "the token leaves the address bar");
  await guest.getByLabel("New password").fill("a long password for sam");
  await guest.getByRole("button", { name: "Save and sign in" }).click();
  await guest.getByRole("button", { name: "Account menu: sam.lee" }).waitFor();
  assert.equal(await guest.getByRole("link", { name: "Settings", exact: true }).count(), 0);
  await guest.getByRole("button", { name: /Account menu/ }).click();
  await guest.getByRole("link", { name: "My account" }).click();
  await guest.getByText("You have none.").waitFor();
  await guest.context().close();
});

test("the owner changes a role, removes the access and gives it back", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/admin/settings/people`);
  const row = page.getByRole("row", { name: /Sam Lee/ });
  const answered = page.waitForResponse((r) => r.url().endsWith("/role"));
  await page.getByLabel("Role of Sam Lee").selectOption("editor");
  await answered;
  assert.equal((await people()).find((p) => p.username === "sam.lee").role, "editor");
  await row.getByRole("button", { name: "Deactivate" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Deactivate" }).click();
  await row.getByText("disabled").waitFor();
  assert.equal((await people()).find((p) => p.username === "sam.lee").status, "disabled");
  await row.getByRole("button", { name: "Turn on again" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Turn on again" }).click();
  await row.getByText("active").waitFor();
  const own = page.getByRole("row", { name: /Site Owner/ });
  assert.equal(await own.getByRole("button", { name: "Deactivate" }).count(), 0, "never oneself");
});

test("an owner makes a password link, and a half-typed invite stays", async () => {
  const { page } = env;
  const link = await otherBrowser();
  await page.getByLabel("Name", { exact: true }).fill("Kim");
  await page
    .getByRole("row", { name: /Sam Lee/ })
    .getByRole("button", { name: "New password link" })
    .click();
  await button("Make the link").click();
  await link.goto(await page.getByRole("textbox", { name: "Link", exact: true }).inputValue());
  assert.equal(await page.getByLabel("Name", { exact: true }).inputValue(), "Kim");
  await page.getByLabel("Name", { exact: true }).fill("");
  await button("Done").click();

  await link.getByLabel("New password").fill("a second password for sam");
  await link.getByRole("button", { name: "Save and sign in" }).click();
  await link.getByRole("button", { name: "Account menu: sam.lee" }).waitFor();
  await link.context().close();
});

test("a one-time sign-in link signs in once", async () => {
  const email = "ada@example.com";
  await env.api("POST", "users", { username: "ada", displayName: "Ada", role: "author", email });
  const link = await env.emailedLink(email);
  const ada = await otherBrowser();
  await ada.goto(link);
  const signIn = ada.getByRole("button", { name: "Sign in" });
  await signIn.waitFor();
  assert.equal(await ada.getByRole("note").count(), 0, "nobody is signed in there");
  assert.equal(new URL(ada.url()).hash, "", "the token leaves the address bar");
  await signIn.click();
  await ada.getByRole("button", { name: "Account menu: ada" }).waitFor();
  await ada.goto(link);
  await ada.getByRole("note").getByText("You are signed in here as ada.").waitFor();
  await ada.context().clearCookies();
  await ada.goto("about:blank"); // else only the hash changes and the page does not load again
  await ada.goto(link);
  await signIn.click();
  await ada.getByText("This link is invalid or has expired").waitFor();
  await ada.context().close();
});

test("an old sign-in is told to sign in again before giving access", async () => {
  const { page, origin } = env;
  await page.route("**/api/admin/auth/account", async (route) => {
    const response = await route.fetch();
    const account = await response.json();
    const sessions = account.sessions.map((s) => ({ ...s, createdAt: "2020-01-01T00:00:00.000Z" }));
    await route.fulfill({ response, json: { ...account, sessions } });
  });
  await page.goto(`${origin}/admin/settings/people`);
  await page.getByText("To give someone access, sign in again first.").waitFor();
  await page.unroute("**/api/admin/auth/account");
});
