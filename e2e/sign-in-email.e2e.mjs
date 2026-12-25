import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { OWNER, startSite } from "./site.mjs";

const OWNER_EMAIL = "owner@example.com";
const outbox = [];
const email = {
  outbox,
  async send(message) {
    outbox.push(message);
    return true;
  },
};

let env;
before(async () => {
  env = await startSite({}, { email, ownerEmail: OWNER_EMAIL });
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const accountMenu = () => env.page.getByRole("button", { name: `Account menu: ${OWNER.username}` });

/** The link of the next email; the server sends it after its answer. */
async function nextLink() {
  for (let i = 0; i < 100 && outbox.length === 0; i++) await new Promise((r) => setTimeout(r, 50));
  const message = outbox.shift();
  assert.equal(message?.to, OWNER_EMAIL);
  return message.text.match(/https?:\S+/)[0];
}

async function signOut() {
  await env.page.getByRole("button", { name: /Account menu/ }).click();
  await button("Sign out").click();
  await env.page.getByRole("heading", { name: "Sign in" }).waitFor();
}

test("the first owner gets the setup link by email", async () => {
  const { page, origin } = env;
  await page.goto(`${origin}/admin/login`);
  await page.getByRole("link", { name: "First time? Set up the owner account" }).click();
  await button("Send me the setup link").click();
  await page.getByText("a setup link is on its way to the owner's email").waitFor();
  await page.goto("about:blank"); // else only the hash changes and the page does not load again
  await page.goto(await nextLink());
  await page.getByLabel("Username").fill(OWNER_EMAIL);
  await page.getByLabel("Your name").fill(OWNER.displayName);
  await page.getByLabel("Password").fill("too short");
  await button("Create the owner account").click();
  // Each field says what is wrong with it, and the link still works after it.
  await page.getByText("Use letters, digits, dots, dashes or underscores", { exact: true }).waitFor();
  await page.getByText("Use at least 12 characters", { exact: true }).waitFor();
  assert.equal(await page.getByText("Invalid input").count(), 0);
  await page.getByLabel("Username").fill(OWNER.username);
  await page.getByLabel("Password").fill(OWNER.password);
  await button("Create the owner account").click();
  await button("I saved them, continue").click();
  await page.getByRole("link", { name: "Skip for now" }).click();
  await accountMenu().waitFor();
});

test("a sign-in link by email signs in, and a username alone gets a hint", async () => {
  const { page } = env;
  await signOut();
  await page.getByLabel("Email or username").fill(OWNER.username);
  await button("Email me a sign-in link").click();
  await page.getByText("Type your email address to get a link.").waitFor();
  await page.getByLabel("Email or username").fill(OWNER_EMAIL);
  await button("Email me a sign-in link").click();
  await page.getByText("a sign-in link is on its way").waitFor();
  await page.goto(await nextLink());
  await button("Sign in").click();
  await accountMenu().waitFor();
});

test("a forgotten password is replaced with a link by email", async () => {
  const { page } = env;
  await signOut();
  await page.getByRole("link", { name: "Forgot password?" }).click();
  await page.getByLabel("Email", { exact: true }).fill(OWNER_EMAIL);
  await button("Email me a reset link").click();
  await page.getByText("a link to set a new password is on its way").waitFor();
  await page.goto(await nextLink());
  await page.getByLabel("New password").fill("a brand new owner password");
  await button("Save and sign in").click();
  await accountMenu().waitFor();
});
