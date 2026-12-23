import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { createDeps, saveBusinessDraft } from "../packages/core/dist/index.js";
import { startSite } from "./site.mjs";

let env;
let owner;
before(async () => {
  env = await startSite();
  await env.signedInSite();
  owner = await env.api("GET", "auth/me");
});
after(() => env?.close());

const button = (name) => env.page.getByRole("button", { name, exact: true });
const readProfile = () => env.api("GET", "business");

/** The owner's AI reads the draft that waits, then saves one, as `save_business_draft` does. */
const aiDrafts = async (texts, documents = []) =>
  saveBusinessDraft(
    createDeps(env.site.platform, "e2e"),
    { type: "ai", userId: owner.userId, role: "owner", clientId: "e2e" },
    { texts, documents },
    (await readProfile()).draftUpdatedAt,
  );

test("the owner reads the AI's draft under Approvals, sends it back, then approves the new one", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", about: "A small studio.", tone: ["warm"] }]);
  await page.goto(`${env.origin}/admin/approvals`);
  await page.getByRole("link", { name: /Business and voice.*Check/ }).click();
  await page.getByText("A small studio.").waitFor();
  await page.getByLabel(/Something to change/).fill("Name the town.");
  await button("Send back with my note").click();
  await page.getByText("Nothing else waits for you.").waitFor();
  assert.equal((await readProfile()).draftSentBack, "Name the town.");

  await aiDrafts([{ locale: "en", about: "A small studio in Exampletown." }]);
  await page.goto(`${env.origin}/admin/business`);
  await button("Approve").click();
  await page.getByText("In use").waitFor();
  const { live, draft } = await readProfile();
  assert.equal(live.texts[0].about, "A small studio in Exampletown.");
  assert.equal(draft, null);
});

test("a draft the AI changed meanwhile is shown again, not approved unseen; then it is discarded", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", about: "A big studio." }]);
  await page.goto(`${env.origin}/admin/business`);
  await page.getByText("A big studio.").first().waitFor();
  await aiDrafts([{ locale: "en", about: "A huge studio." }]);
  await button("Approve").click();
  await page.getByRole("alert").getByText("Your AI changed the draft. Check it again.").waitFor();
  await page.getByText("A huge studio.").first().waitFor();
  assert.notEqual((await readProfile()).draft, null);

  // The same on the screen that goes through what waits one by one.
  await page.goto(`${env.origin}/admin/approvals/review`);
  await page.getByText("A huge studio.").first().waitFor();
  await aiDrafts([{ locale: "en", about: "A giant studio." }]);
  await button("Approve").click();
  await page.getByRole("alert").getByText("it was changed meanwhile").waitFor();
  assert.equal((await readProfile()).live.texts[0].about, "A small studio in Exampletown.");

  await page.goto(`${env.origin}/admin/business`);
  await button("Discard").click();
  await page
    .getByRole("dialog")
    .getByRole("button", { name: /Discard/ })
    .click();
  await page.getByText("In use").waitFor();
  const { draft, live } = await readProfile();
  assert.equal(draft, null);
  assert.equal(live.texts[0].about, "A small studio in Exampletown.");
});

test("the owner changes the profile by hand", async () => {
  const { page } = env;
  await page.goto(`${env.origin}/admin/business`);
  await page.getByRole("button", { name: /^Edit About/ }).click();
  await page.getByRole("dialog").getByRole("textbox").first().fill("A studio by the sea.");
  await page.getByRole("dialog").getByRole("button", { name: "Save" }).click();
  await page.getByText("A studio by the sea.").waitFor();
  assert.equal((await readProfile()).live.texts[0].about, "A studio by the sea.");
});

test("an editor reads the draft but has no buttons to answer it", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", goals: ["More courses"] }]);
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...owner, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "Business and voice", exact: true }).click();
  await page.getByText("More courses").first().waitFor();
  assert.equal(await button("Approve").count(), 0);
  assert.equal(await button("Discard").count(), 0);
  assert.equal(await page.getByRole("button", { name: /^Edit/ }).count(), 0);
});
