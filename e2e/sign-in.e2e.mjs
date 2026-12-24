import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

let env;
let codes = [];
before(async () => {
  env = await startSite();
});
after(() => env?.close());

test("the setup link makes the owner, shows the recovery codes once and signs in", async () => {
  const { page } = env;
  await page.goto(await env.setupLink());
  await page.getByLabel("Username").fill(OWNER.username);
  assert.equal(new URL(page.url()).hash, "", "the token leaves the address bar");
  await page.getByLabel("Your name").fill(OWNER.displayName);
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Create the owner account" }).click();
  const list = page.getByRole("list", { name: "Recovery codes" });
  await list.waitFor();
  codes = await list.getByRole("listitem").allTextContents();
  assert.equal(codes.length, 10);
  await page.getByRole("button", { name: "I saved them, continue" }).click();
  // The site is empty, so its setup comes first.
  await page.getByRole("link", { name: "Skip for now" }).click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();
});

test("signing out leads to sign in, and the password signs in again", async () => {
  const { page } = env;
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await page.getByLabel("Email or username").fill(OWNER.username);
  await page.getByLabel("Password").fill("a wrong password for sure");
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("alert").waitFor();
  await page.getByLabel("Password").fill(OWNER.password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();
});

test("a signed-out visitor of an admin page is sent to sign in", async () => {
  const { page } = env;
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("heading", { name: "Sign in" }).waitFor();
});

test("a recovery code sets a new password and signs in", async () => {
  const { page } = env;
  await page.getByRole("link", { name: /recovery code/ }).click();
  await page.getByRole("heading", { name: "Use a recovery code" }).waitFor();
  await page.getByLabel("Email or username").fill(OWNER.username);
  await page.getByLabel("Recovery code").fill(codes[0]);
  await page.getByLabel("New password").fill("a brand new owner password");
  await page.getByRole("button", { name: "Set the new password" }).click();
  await page.getByText("You have 9 recovery codes left.").waitFor();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByRole("button", { name: `Account menu: ${OWNER.username}` }).waitFor();
});

test("a site without an email provider offers no email links", async () => {
  const { page } = env;
  await page.getByRole("button", { name: /Account menu/ }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("link", { name: /recovery code/ }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Email me a sign-in link" }).count(), 0);
  await page.getByRole("link", { name: /First time/ }).click();
  await page.getByText("Open the setup link the server printed").waitFor();
});
