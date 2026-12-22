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
const draftCard = () => env.page.getByRole("region", { name: "Draft from your AI assistant" });
const liveCard = () => env.page.getByRole("region", { name: "Live profile" });
const readProfile = () => env.api("GET", "business");

/** The owner's AI saves a draft, as `save_business_draft` does. */
const aiDrafts = (texts) =>
  saveBusinessDraft(
    createDeps(env.site.platform, "e2e"),
    { type: "ai", userId: owner.userId, role: "owner", clientId: "e2e" },
    { texts },
  );

test("the owner opens the AI's draft from Approvals, sends it back, then approves the new one", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", about: "A small studio.", tone: ["warm"] }]);
  await page.goto(`${env.origin}/admin/approvals`);
  await page.getByRole("link", { name: "Open Business and voice to answer" }).click();
  await draftCard().getByText("A small studio.").waitFor();
  await liveCard().getByText("Empty.").waitFor();

  await button("Send back").click();
  await page.getByRole("alert").getByText("Write a note first").waitFor();
  await page.getByLabel("Note, if you send it back").fill("Name the town.");
  await button("Send back").click();
  await draftCard().getByText("“Name the town.”").waitFor();
  assert.equal((await readProfile()).draftSentBack, "Name the town.");

  await aiDrafts([{ locale: "en", about: "A small studio in Exampletown." }]);
  await page.reload();
  await button("Approve").click();
  await page.getByRole("status").getByText("Approved.").waitFor();
  await liveCard().getByText("A small studio in Exampletown.").waitFor();
  assert.equal(await draftCard().count(), 0);
  assert.equal((await readProfile()).draft, null);
});

test("a draft the AI changed meanwhile is shown again, not approved unseen; then it is discarded", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "fa", about: "یک استودیو" }]);
  await page.goto(`${env.origin}/admin/business`);
  await draftCard().getByText("یک استودیو").waitFor();
  await aiDrafts([{ locale: "en", about: "A big studio." }]);

  await button("Approve").click();
  await page.getByRole("alert").getByText("Your AI changed the draft. Check it again.").waitFor();
  await draftCard().getByText("A big studio.").waitFor();
  await draftCard().getByText("A small studio in Exampletown.").waitFor();
  assert.notEqual((await readProfile()).draft, null);

  await button("Discard").click();
  await button("Cancel").click();
  await button("Discard").click();
  await button("Yes, discard the draft").click();
  await page.getByText("The draft is discarded.").waitFor();
  const { draft, live } = await readProfile();
  assert.equal(draft, null);
  assert.equal(live.texts[0].about, "A small studio in Exampletown.");
});

test("words the owner added to the live profile after the draft are marked as not in the draft", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", say: ["handmade"] }]);
  const { live } = await readProfile();
  await env.api("PUT", "business", { ...live, texts: [{ ...live.texts[0], goals: ["Sell online"] }] });
  await page.goto(`${env.origin}/admin/business`);
  await draftCard().getByText("Not in the draft").waitFor();
  await draftCard().getByText("Sell online").waitFor();
  await draftCard().getByText("Approve replaces the whole live profile with this draft.").waitFor();
});

test("an editor reads the draft but has no buttons to answer it", async () => {
  const { page } = env;
  await aiDrafts([{ locale: "en", goals: ["More courses"] }]);
  await page.route("**/api/admin/auth/me", (route) => route.fulfill({ json: { ...owner, role: "editor" } }));
  await page.goto(`${env.origin}/admin/`);
  await page.getByRole("link", { name: "Business and voice" }).click();
  await draftCard().getByText("More courses").waitFor();
  await draftCard().getByText("An owner or admin answers this draft.").waitFor();
  assert.equal(await button("Approve").count(), 0);
});
