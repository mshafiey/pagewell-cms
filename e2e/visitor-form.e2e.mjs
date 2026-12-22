// A visitor writes to a local site: the contact form sends although there is no bot check key.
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

test("the contact form of a local site sends the message without a bot check", async () => {
  const { page } = env;
  const contact = { id: "01JC0000000000000000000E01", type: "contact", data: { heading: "Write to us" } };
  const translations = [{ locale: "en", title: "Contact", slug: "contact", blocks: [contact] }];
  const { id } = await env.api("POST", "pages", { translations });
  await env.api("POST", `pages/${id}/transition`, { to: "published" });

  await page.goto(`${env.origin}/en/contact/`);
  await page.getByLabel("Your name").fill("Sam");
  await page.getByLabel("Your email").fill("sam@example.test");
  await page.getByLabel("Your message").fill("Are you open on Monday?");
  await page.getByRole("button", { name: "Send" }).click();
  await page.getByText("Thank you. We will answer by email soon.").waitFor();
  const { items } = await env.api("GET", "messages");
  assert.deepEqual(
    items.map((m) => m.message),
    ["Are you open on Monday?"],
  );
});
