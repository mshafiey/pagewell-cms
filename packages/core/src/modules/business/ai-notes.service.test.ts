import type { BusinessProfile } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, auditRows, contentTestDeps, expectAudited } from "../content.test-utils.js";
import { isProfileEmpty, loadAiFacts } from "./ai-facts.js";
import { addAiNote, finishAiNote, listAiNotes, removeAiNote } from "./ai-notes.service.js";
import { saveBusinessDraft, updateBusinessProfile } from "./business.service.js";
import { mergeProfile } from "./business-merge.js";

let t: TestDeps;
const owner = as("owner");
const ai = aiAs("owner");

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("AI notes", () => {
  it("lets a person add a note (for the profile by default), audited", async () => {
    const row = await expectAudited(t, "ai_note.added", () =>
      addAiNote(t.deps, owner, { text: "Mention the opening day", targetId: "about" }),
    );
    expect(row.viaAi).toBe(false);
    const [note] = await listAiNotes(t.deps, owner);
    expect(note).toMatchObject({ text: "Mention the opening day", targetType: "profile", status: "open" });
  });

  it("refuses the AI adding or removing notes, and an editor reading them", async () => {
    await addAiNote(t.deps, owner, { text: "One" });
    const [note] = await listAiNotes(t.deps, ai);
    await expect(addAiNote(t.deps, ai, { text: "x" })).rejects.toMatchObject({ code: "forbidden" });
    await expect(removeAiNote(t.deps, ai, note?.id ?? "")).rejects.toMatchObject({ code: "forbidden" });
    await expect(listAiNotes(t.deps, as("editor"))).rejects.toMatchObject({ code: "forbidden" });
  });

  it("refuses an empty note and a bad target id", async () => {
    await expect(addAiNote(t.deps, owner, { text: "  " })).rejects.toMatchObject({ name: "ZodError" });
    await expect(addAiNote(t.deps, owner, { text: "x", targetId: "a b" })).rejects.toMatchObject({
      name: "ZodError",
    });
  });

  it("lists open notes oldest first; the AI marks one done once, audited as via AI", async () => {
    await addAiNote(t.deps, owner, { text: "First" });
    t.clock.advance(1000);
    await addAiNote(t.deps, owner, { text: "یادداشت دوم" });
    const open = await listAiNotes(t.deps, ai, { status: "open" });
    expect(open.map((n) => n.text)).toEqual(["First", "یادداشت دوم"]);
    const id = open[0]?.id ?? "";
    const row = await expectAudited(t, "ai_note.done", () => finishAiNote(t.deps, ai, id));
    expect(row.viaAi).toBe(true);
    expect((await finishAiNote(t.deps, ai, id)).status).toBe("done");
    expect(await auditRows(t, "ai_note.done")).toHaveLength(1);
    expect(await listAiNotes(t.deps, ai, { status: "open" })).toHaveLength(1);
  });

  it("lets a person remove a note; an unknown id is not found", async () => {
    const note = await addAiNote(t.deps, owner, { text: "Gone soon" });
    await expectAudited(t, "ai_note.removed", () => removeAiNote(t.deps, owner, note.id));
    await expect(removeAiNote(t.deps, owner, note.id)).rejects.toMatchObject({ code: "not_found" });
    await expect(finishAiNote(t.deps, ai, note.id)).rejects.toMatchObject({ code: "not_found" });
  });

  it("keeps at most 50 open notes", async () => {
    for (let i = 0; i < 50; i++) await addAiNote(t.deps, owner, { text: `n${i}` });
    await expect(addAiNote(t.deps, owner, { text: "one more" })).rejects.toMatchObject({ code: "conflict" });
  });
});

describe("loadAiFacts", () => {
  it("sees an empty profile, no draft and no notes on a new site, in one query", async () => {
    t.queries.length = 0;
    expect(await loadAiFacts(t.deps, ai)).toEqual({
      profileEmpty: true,
      draftWaiting: false,
      openNotes: 0,
      canDraftProfile: true,
    });
    expect(t.queries).toHaveLength(1);
  });

  it("counts open notes and sees a waiting draft; an editor's AI sees no notes", async () => {
    await addAiNote(t.deps, owner, { text: "Shorter" });
    await saveBusinessDraft(t.deps, ai, { texts: [{ locale: "en", about: "A shop." }] });
    expect(await loadAiFacts(t.deps, ai)).toMatchObject({
      profileEmpty: true,
      draftWaiting: true,
      openNotes: 1,
    });
    expect(await loadAiFacts(t.deps, aiAs("editor"))).toMatchObject({ openNotes: 0, canDraftProfile: false });
  });

  it("sees a filled live profile as not empty", async () => {
    await updateBusinessProfile(t.deps, owner, { texts: [{ locale: "fa", about: "فروشگاه" }] });
    expect((await loadAiFacts(t.deps, ai)).profileEmpty).toBe(false);
  });

  it("ignores empty strings and lists when it checks for an empty profile", () => {
    expect(isProfileEmpty({ texts: [{ locale: "en", about: "", tone: [] }], documents: [] })).toBe(true);
    expect(isProfileEmpty({ texts: [], documents: [{ title: "a", text: "b" }] })).toBe(false);
  });
});

describe("mergeProfile", () => {
  it("replaces the sent fields per language and document title, and keeps the rest", () => {
    const base: BusinessProfile = {
      texts: [{ locale: "en", about: "old", tone: ["warm"] }],
      documents: [{ title: "Prices", text: "old" }],
    };
    const part: BusinessProfile = {
      texts: [
        { locale: "en", about: "new" },
        { locale: "fa", about: "تازه" },
      ],
      documents: [
        { title: "Prices", text: "new" },
        { title: "Hours", text: "7-18" },
      ],
    };
    expect(mergeProfile(base, part)).toEqual({
      texts: [
        { locale: "en", about: "new", tone: ["warm"] },
        { locale: "fa", about: "تازه" },
      ],
      documents: part.documents,
    });
  });

  it("keeps the old value when a field is sent as undefined", () => {
    const base: BusinessProfile = { texts: [{ locale: "en", about: "old" }], documents: [] };
    const part: BusinessProfile = {
      texts: [{ locale: "en", about: undefined, example: "x" }],
      documents: [],
    };
    expect(mergeProfile(base, part).texts).toEqual([{ locale: "en", about: "old", example: "x" }]);
  });
});
