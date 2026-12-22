import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { startSite } from "./site.mjs";

const HOOK = "https://receiver.example.com/hooks/pagewell";

let env;
before(async () => {
  env = await startSite();
  await env.signedInSite();
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const secretField = () => env.page.getByLabel("Copy this secret to the other system now.");

/** Reads the secret on the screen, then says it is saved. */
async function takeSecret() {
  const secret = await secretField().inputValue();
  assert.ok(secret.length >= 40, "a 32-byte secret");
  await button("I saved it").click();
  await secretField().waitFor({ state: "detached" });
  return secret;
}

test("the owner sets the webhook, sees each secret once, makes a new one and removes the webhook", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "Settings", exact: true }).click();
  await page.getByRole("link", { name: "Webhook" }).click();

  await page.getByLabel("Address").fill("https://10.0.0.8/hook");
  await button("Set webhook").click();
  await page.getByRole("alert").getByText("Give a full https address").waitFor();
  assert.equal(await page.getByLabel("Address").inputValue(), "https://10.0.0.8/hook", "kept to correct it");

  await page.getByLabel("Address").fill(HOOK);
  await button("Set webhook").click();
  const first = await takeSecret();
  assert.equal((await env.api("GET", "webhook")).webhook.url, HOOK);

  await page.reload();
  await page.getByText(HOOK).waitFor();
  assert.ok(!(await page.content()).includes(first), "the secret is gone after a reload");

  await button("New secret").click();
  await button("Cancel").click();
  await button("New secret").click();
  await button("Yes, make a new secret").click();
  assert.notEqual(await takeSecret(), first);

  await page.getByLabel("New address").fill(`${HOOK}/2`);
  await button("Change address").click();
  assert.equal((await env.api("GET", "webhook")).webhook.url, HOOK, "not changed before the confirmation");
  await button("Yes, change the address").click();
  await takeSecret();
  await page.getByText(`${HOOK}/2`).waitFor();

  await button("Remove").click();
  await button("Yes, remove the webhook").click();
  await page.getByText("The webhook is removed.").waitFor();
  assert.equal((await env.api("GET", "webhook")).webhook, null);
  await button("Set webhook").waitFor();
});

test("a webhook removed in another tab is not shown any more after a failed rotation", async () => {
  const { page } = env;
  await env.api("PUT", "webhook", { url: HOOK });
  await page.goto(`${env.origin}/admin/webhook`);
  await button("New secret").click();
  await env.api("DELETE", "webhook");
  await button("Yes, make a new secret").click();
  await page.getByRole("alert").getByText("No webhook is set").waitFor();
  await button("Set webhook").waitFor();
});

test("an editor has no Settings in the menu, and the address of the webhook leads them away", async () => {
  const { page } = env;
  const me = await env.api("GET", "auth/me");
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...me, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "Approvals" }).waitFor();
  assert.equal(await page.getByRole("link", { name: "Settings", exact: true }).count(), 0);
  await page.goto(`${env.origin}/admin/webhook`);
  await page.getByText("An owner or admin changes the settings.").waitFor();
  assert.equal(await page.getByRole("link", { name: "Webhook" }).count(), 0);
});
