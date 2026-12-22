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

/** The owner's AI reads the draft that waits, then saves one, as `save_business_draft` does. */
const aiDrafts = async (texts, documents = []) =>
  saveBusinessDraft(
    createDeps(env.site.platform, "e2e"),
    { type: "ai", userId: owner.userId, role: "owner", clientId: "e2e" },
    { texts, documents },
    (await readProfile()).draftUpdatedAt,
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

const discard = async () => {
  const { draftUpdatedAt } = await readProfile();
  if (draftUpdatedAt) await env.api("POST", "business/draft/discard", { draftUpdatedAt });
};
/** The inputs of one language on the screen that changes the profile by hand. */
const language = (name) =>
  env.page.locator("details").filter({ has: env.page.locator("summary", { hasText: name }) });
const openEdit = async () => {
  await env.page.goto(`${env.origin}/admin/business`);
  await env.page.getByRole("link", { name: "Change it by hand" }).click();
  await env.page.getByRole("heading", { name: "Change Business and voice" }).waitFor();
};

test("the owner changes the live profile by hand, in two languages", async () => {
  const { page } = env;
  await discard();
  await openEdit();
  await language("English").getByLabel("About the business").fill("A studio by the sea.");
  await language("English").getByRole("button", { name: "Add Offer" }).click();
  await language("English").getByLabel("Price", { exact: true }).fill("20");
  await language("Persian").locator("summary").click();
  await language("Persian").getByLabel("Tone of voice").fill("گرم\n\nکوتاه\n");
  await button("Save").click();
  await page.getByRole("alert").getByText("Offer 1, Name (English)").waitFor();

  await language("English").getByLabel("Name", { exact: true }).fill("Course");
  await button("Save").click();
  await page.getByRole("status").getByText("Saved.").waitFor();
  const { live, draft } = await readProfile();
  const textIn = (locale) => live.texts.find((t) => t.locale === locale);
  assert.equal(draft, null);
  assert.equal(textIn("en").about, "A studio by the sea.");
  assert.deepEqual(textIn("en").offers, [{ name: "Course", price: "20" }]);
  assert.deepEqual(textIn("fa").tone, ["گرم", "کوتاه"]);
});

test("a draft the AI saves while the owner writes is kept, with the owner's words on top", async () => {
  const { page } = env;
  await openEdit();
  await language("English").getByLabel("About the business").fill("Words by hand.");
  await aiDrafts([{ locale: "en", about: "Words of the AI.", goals: ["Teach"] }]);
  await button("Save").click();
  await page
    .getByRole("alert")
    .getByText("Changed on both sides, yours is in the form: About the business (English).")
    .waitFor();
  assert.equal((await readProfile()).draft.texts[0].about, "Words of the AI.", "nothing is saved unseen");
  assert.equal(await language("English").getByLabel("Goals").inputValue(), "Teach");
  assert.equal(await language("English").getByLabel("About the business").inputValue(), "Words by hand.");

  await button("Save the draft").click();
  await page.getByRole("status").getByText("The draft is saved.").waitFor();
  const { live, draft } = await readProfile();
  assert.equal(draft.texts[0].about, "Words by hand.");
  assert.deepEqual(draft.texts[0].goals, ["Teach"]);
  assert.equal(live.texts[0].about, "A studio by the sea.");
});

test("a document the AI adds while the owner changes another one stays in the draft", async () => {
  const { page } = env;
  await aiDrafts([], [{ title: "Prices", text: "Cup 5" }]);
  await openEdit();
  await language("Documents").locator("summary").click();
  await language("Documents").getByLabel("Text", { exact: true }).fill("Cup 6");
  await aiDrafts([], [{ title: "Hours", text: "Mon 9" }]);
  await button("Save the draft").click();
  await page.getByRole("alert").getByText("Not saved yet").waitFor();
  await button("Save the draft").click();
  await page.getByRole("status").getByText("The draft is saved.").waitFor();
  assert.deepEqual((await readProfile()).draft.documents, [
    { title: "Prices", text: "Cup 6" },
    { title: "Hours", text: "Mon 9" },
  ]);
});

test("a draft the AI saves during a save of the live profile is shown with the owner's words on top", async () => {
  const { page } = env;
  await discard();
  await openEdit();
  await language("English").getByLabel("About the business").fill("Live words.");
  await page.route("**/api/admin/business", async (route) => {
    if (route.request().method() === "PUT") await aiDrafts([{ locale: "en", goals: ["Teach more"] }]);
    await route.continue();
  });
  await button("Save").click();
  await page.getByRole("alert").getByText("Saved, and your AI saved a draft at the same moment.").waitFor();
  await page.unroute("**/api/admin/business");
  assert.equal(await language("English").getByLabel("About the business").inputValue(), "Live words.");
  assert.equal(await language("English").getByLabel("Goals").inputValue(), "Teach more");
  const { live, draft } = await readProfile();
  assert.equal(live.texts[0].about, "Live words.");
  assert.notEqual(draft.texts[0].about, "Live words.");
  await button("Save the draft").click();
  await page.getByRole("status").getByText("The draft is saved.").waitFor();
  assert.equal((await readProfile()).draft.texts[0].about, "Live words.");
});

test("leaving with unsaved words asks first, and words typed during a save stay", async () => {
  const { page } = env;
  await openEdit();
  const about = language("English").getByLabel("About the business");
  await about.fill("First words.");
  page.once("dialog", (dialog) => dialog.dismiss());
  await page.getByRole("link", { name: "← Business and voice" }).click();
  assert.equal(await about.inputValue(), "First words.");

  await page.route("**/api/admin/business/draft", async (route) => {
    await about.fill("First words, and more.");
    await route.continue();
  });
  await button("Save the draft").click();
  await page.getByRole("status").getByText("The draft is saved.").waitFor();
  await page.unroute("**/api/admin/business/draft");
  assert.equal(await about.inputValue(), "First words, and more.");
  assert.equal((await readProfile()).draft.texts[0].about, "First words.");
  await button("Save the draft").click();
  await page.waitForFunction(async () => {
    const { draft } = await (await fetch("/api/admin/business")).json();
    return draft.texts[0].about === "First words, and more.";
  });
  await discard();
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
  assert.equal(await page.getByRole("link", { name: "Change it by hand" }).count(), 0);
});
