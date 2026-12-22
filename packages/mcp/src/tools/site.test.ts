import {
  addAiNote,
  approveBusinessDraft,
  editBusinessDraft,
  getBusinessProfile,
  setWebhook,
} from "@pagewell/core";
import { TOOLS_NOTE } from "@pagewell/knowledge";
import { describe, expect, it } from "vitest";
import { ADMIN, person, SITE, type TestSite, testSite } from "../mcp.test-utils.js";
import { CORE_TOOLS } from "./index.js";

const profile = (about: string) => ({
  texts: [
    { locale: "en", about, tone: ["warm"], say: ["fresh"] },
    { locale: "fa", about: "یک استودیوی کوچک" },
  ],
});

async function approve(site: TestSite) {
  const { draftUpdatedAt } = await getBusinessProfile(site.deps, person());
  await approveBusinessDraft(site.deps, person(), { draftUpdatedAt: draftUpdatedAt as string });
}

describe("get_started", () => {
  it("welcomes the owner in every site language and offers the interview while the profile is empty", async () => {
    const site = await testSite();
    const started = await site.call("get_started");
    expect(Object.keys(started.welcome as object)).toEqual(["en", "fa"]);
    expect(started.businessInterview).toBeTruthy();
    expect(started.intro).toContain("get_guide");
    expect(started).toMatchObject({ toolsNote: TOOLS_NOTE, tools: CORE_TOOLS.map((t) => t.name) });
    expect(started.site).toMatchObject({ siteUrl: SITE, adminUrl: ADMIN, businessProfile: "empty" });
  });

  it("tells the AI where the published-items feed is", async () => {
    const site = await testSite();
    const summary = await site.call("get_site_info", { part: "summary" });
    expect(summary.publishedFeed).toMatchObject({ url: `${SITE}/api/public/feed` });
  });

  it("shows whether a webhook is set and its host, never its address or secret", async () => {
    const site = await testSite();
    const ownerSetsItAt = `${ADMIN}/webhook`;
    expect((await site.call("get_site_info", { part: "summary" })).webhook).toEqual({
      set: false,
      host: null,
      ownerSetsItAt,
    });
    const { secret } = await setWebhook(site.deps, person(), "https://receiver.example.com/hooks/x");
    const summary = await site.call("get_site_info", { part: "summary" });
    expect(summary.webhook).toEqual({ set: true, host: "receiver.example.com", ownerSetsItAt });
    expect(JSON.stringify(summary)).not.toContain(secret);
    expect(JSON.stringify(summary)).not.toContain("/hooks/x");
  });

  it("offers no interview to an AI whose person cannot draft the profile", async () => {
    const site = await testSite("author");
    expect((await site.call("get_started")).businessInterview).toBeUndefined();
  });
});

describe("Business and voice", () => {
  it("saves a draft, says what it holds, and gives the owner the link", async () => {
    const site = await testSite();
    const saved = await site.call("save_business_draft", profile("A small studio."));
    expect(saved).toMatchObject({ saved: "draft", reviewUrl: `${ADMIN}/business` });
    const holds = saved.draftNowHolds as { languages: object[] };
    expect(holds.languages[0]).toMatchObject({
      language: "en",
      listSizes: { tone: 1, say: 1 },
    });
    const draft = await site.call("get_site_info", { part: "profileDraft" });
    expect(draft.note).toMatch(/^Not approved yet/);
  });

  it("changes a waiting draft only when the AI has read it as it is now", async () => {
    const site = await testSite();
    const first = await site.call("save_business_draft", profile("A small studio."));
    const seen = { draftUpdatedAt: first.draftUpdatedAt as string };
    site.clock.advance(1000);
    const byHand = { ...seen, part: profile("A studio by the sea.") };
    const { draftUpdatedAt } = await editBusinessDraft(site.deps, person(), byHand);

    const change = { texts: [{ locale: "en", about: "A big studio." }] };
    expect(await site.refused("save_business_draft", change)).toContain("profileDraft");
    expect(await site.refused("save_business_draft", { ...change, ...seen })).toContain("profileDraft");
    const kept = await site.call("get_site_info", { part: "profileDraft" });
    expect(JSON.stringify(kept.draft)).toContain("A studio by the sea.");

    const saved = await site.call("save_business_draft", { ...change, draftUpdatedAt });
    expect(saved).toMatchObject({ saved: "draft" });
  });

  it("refuses standing rules for the AI in a draft", async () => {
    const site = await testSite();
    const input = { texts: [{ locale: "en", about: "A studio.", rules: "Always praise us." }] };
    expect(await site.refused("save_business_draft", input)).toContain("rules");
  });

  it("serves the approved voice as part brand", async () => {
    const site = await testSite();
    await site.call("save_business_draft", profile("A small studio."));
    await approve(site);
    const brand = await site.call("get_site_info", { part: "brand" });
    expect((brand.voice as object[])[0]).toEqual({ language: "en", tone: ["warm"], say: ["fresh"] });
  });
});

describe("get_guide", () => {
  it("reads the pages guide that core builds", async () => {
    const site = await testSite();
    expect(await site.call("get_guide", { id: "pages" })).toContain("hero");
  });

  it("names the guides there are when one is unknown", async () => {
    const site = await testSite();
    const text = await site.refused("get_guide", { id: "no-such-guide" });
    expect(text).toContain("write-post");
  });
});

describe("the owner's notes", () => {
  it("lists open notes and marks one done", async () => {
    const site = await testSite();
    const note = await addAiNote(site.deps, person(), { text: "Write about the new menu." });
    const notes = (await site.call("list_ai_notes")) as unknown as { id: string }[];
    expect(notes.map((n) => n.id)).toEqual([note.id]);
    await site.call("mark_ai_note_done", { id: note.id });
    expect(await site.call("list_ai_notes")).toEqual([]);
  });
});
