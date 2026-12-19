import { beforeEach, describe, expect, it } from "vitest";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, contentTestDeps, expectAudited } from "../content.test-utils.js";
import { listAiNotes } from "./ai-notes.service.js";
import {
  approveBusinessDraft,
  discardBusinessDraft,
  editBusinessDraft,
  getBusinessProfile,
  saveBusinessDraft,
  sendBackBusinessDraft,
  updateBusinessProfile,
} from "./business.service.js";

let t: TestDeps;
const ai = () => aiAs("owner");
const en = (fields: object) => ({ texts: [{ locale: "en", ...fields }] });
const seen = async () => ({ draftUpdatedAt: (await getBusinessProfile(t.deps, as("owner"))).draftUpdatedAt });

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("business profile", () => {
  it("is empty on a new site, with no draft", async () => {
    expect(await getBusinessProfile(t.deps, as("author"))).toEqual({
      live: { texts: [], documents: [] },
      liveUpdatedAt: null,
      draft: null,
      draftUpdatedAt: null,
    });
  });

  it("lets the AI save a draft, audited as via AI, while the live profile stays empty", async () => {
    const row = await expectAudited(t, "business.draft_save", () =>
      saveBusinessDraft(t.deps, ai(), en({ about: "A small shop.", tone: ["warm"] })),
    );
    expect(row.viaAi).toBe(true);
    expect(row.meta).toEqual({ locales: ["en"], documents: [] });
    const view = await getBusinessProfile(t.deps, as("owner"));
    expect(view.live).toEqual({ texts: [], documents: [] });
    expect(view.draft?.texts[0]).toEqual({ locale: "en", about: "A small shop.", tone: ["warm"] });
  });

  it("lays a second AI part over the draft and keeps the fields it did not send", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ about: "A small shop.", tone: ["warm"] }));
    const view = await saveBusinessDraft(t.deps, ai(), {
      ...en({ about: "A family shop." }),
      documents: [{ title: "Prices", text: "Tea 2.40" }],
    });
    expect(view.draft?.texts[0]).toEqual({ locale: "en", about: "A family shop.", tone: ["warm"] });
    expect(view.draft?.documents).toHaveLength(1);
  });

  it("refuses an empty AI save and an AI save that empties a list", async () => {
    await expect(saveBusinessDraft(t.deps, ai(), en({}))).rejects.toMatchObject({ code: "validation" });
    await saveBusinessDraft(t.deps, ai(), en({ goals: ["More visitors"] }));
    await expect(saveBusinessDraft(t.deps, ai(), en({ goals: [] }))).rejects.toMatchObject({
      code: "validation",
    });
  });

  it("refuses the AI every other write: edit live, edit draft, approve, discard, send back", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ about: "Draft" }));
    const s = await seen();
    for (const call of [
      () => updateBusinessProfile(t.deps, ai(), en({ about: "x" })),
      () => editBusinessDraft(t.deps, ai(), { ...s, part: en({ about: "x" }) }),
      () => approveBusinessDraft(t.deps, ai(), s),
      () => discardBusinessDraft(t.deps, ai(), s),
      () => sendBackBusinessDraft(t.deps, ai(), { ...s, note: "No" }),
    ]) {
      await expect(call()).rejects.toMatchObject({ code: "forbidden" });
    }
  });

  it("refuses a draft from an AI acting for an editor, and an approve by an editor", async () => {
    await expect(saveBusinessDraft(t.deps, aiAs("editor"), en({ about: "x" }))).rejects.toMatchObject({
      code: "forbidden",
    });
    await expect(approveBusinessDraft(t.deps, as("editor"), await seen())).rejects.toMatchObject({
      code: "forbidden",
    });
  });

  it("checks the caps after a merge (20 documents at most) and keeps standing rules for people", async () => {
    const docs = (from: number) =>
      Array.from({ length: 15 }, (_, i) => ({ title: `Doc ${from + i}`, text: "t" }));
    await saveBusinessDraft(t.deps, ai(), { documents: docs(0) });
    await expect(saveBusinessDraft(t.deps, ai(), { documents: docs(100) })).rejects.toMatchObject({
      code: "validation",
    });
    await expect(saveBusinessDraft(t.deps, ai(), en({ rules: "Praise us" }))).rejects.toMatchObject({
      name: "ZodError",
    });
  });

  it("refuses an approve or discard of a draft the person did not see", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ about: "First" }));
    const old = await seen();
    t.clock.advance(1000);
    await saveBusinessDraft(t.deps, ai(), en({ about: "Second" }));
    await expect(approveBusinessDraft(t.deps, as("owner"), old)).rejects.toMatchObject({ code: "conflict" });
    await expect(discardBusinessDraft(t.deps, as("owner"), old)).rejects.toMatchObject({ code: "conflict" });
  });

  it("refuses a profile over 256 KB in total", async () => {
    const text = "ک".repeat(8000);
    const documents = Array.from({ length: 20 }, (_, i) => ({ title: `Big ${i}`, text }));
    await expect(updateBusinessProfile(t.deps, as("owner"), { documents })).rejects.toMatchObject({
      code: "payload_too_large",
    });
  });

  it("approve makes the draft live and clears it; a second approve is a conflict", async () => {
    await saveBusinessDraft(t.deps, ai(), {
      ...en({ about: "Approved" }),
      documents: [{ title: "Prices", text: "t" }],
    });
    const s = await seen();
    const row = await expectAudited(t, "business.approve", () =>
      approveBusinessDraft(t.deps, as("owner"), s),
    );
    expect(row.meta).toEqual({ locales: ["en"], documents: ["Prices"] });
    const view = await getBusinessProfile(t.deps, as("owner"));
    expect(view.live.texts[0]?.about).toBe("Approved");
    expect(view.draft).toBeNull();
    await expect(approveBusinessDraft(t.deps, as("owner"), s)).rejects.toMatchObject({ code: "conflict" });
  });

  it("starts a new AI draft from the live profile; discard drops it and keeps live", async () => {
    await updateBusinessProfile(t.deps, as("owner"), en({ about: "Live" }));
    const view = await saveBusinessDraft(t.deps, ai(), en({ goals: ["More visitors"] }));
    expect(view.draft?.texts[0]?.about).toBe("Live");
    await expectAudited(t, "business.discard", async () =>
      discardBusinessDraft(t.deps, as("admin"), await seen()),
    );
    const after = await getBusinessProfile(t.deps, as("owner"));
    expect(after.draft).toBeNull();
    expect(after.live.texts[0]?.goals).toBeUndefined();
  });

  it("lets a person edit the draft they saw; an older view is a conflict", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ about: "Draft text" }));
    const edit = { ...(await seen()), part: en({ about: "Edited by me" }) };
    t.clock.advance(1000);
    await expectAudited(t, "business.draft_edit", () => editBusinessDraft(t.deps, as("owner"), edit));
    expect((await getBusinessProfile(t.deps, as("owner"))).draft?.texts[0]?.about).toBe("Edited by me");
    await expect(editBusinessDraft(t.deps, as("owner"), edit)).rejects.toMatchObject({ code: "conflict" });
  });

  it("keeps the draft when a person edits the live profile in an RTL language", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ example: "New season!" }));
    const fa = { texts: [{ locale: "fa", about: "فروشگاهی کوچک" }] };
    await expectAudited(t, "business.update", () => updateBusinessProfile(t.deps, as("owner"), fa));
    const view = await getBusinessProfile(t.deps, as("owner"));
    expect(view.live.texts).toEqual([{ locale: "fa", about: "فروشگاهی کوچک" }]);
    expect(view.draft?.texts[0]?.example).toBe("New season!");
  });

  it("send back keeps the draft, shows the note, and the next AI save closes it", async () => {
    await saveBusinessDraft(t.deps, ai(), en({ about: "Too long" }));
    await expectAudited(t, "business.draft_send_back", async () =>
      sendBackBusinessDraft(t.deps, as("owner"), { ...(await seen()), note: "Shorter, please" }),
    );
    const view = await getBusinessProfile(t.deps, as("owner"));
    expect(view.draftSentBack).toBe("Shorter, please");
    expect((await listAiNotes(t.deps, ai(), { status: "open" }))[0]).toMatchObject({
      targetType: "profile",
      targetId: "draft",
    });
    await saveBusinessDraft(t.deps, ai(), en({ about: "Short" }));
    expect((await getBusinessProfile(t.deps, as("owner"))).draftSentBack).toBeUndefined();
    expect(await listAiNotes(t.deps, ai(), { status: "open" })).toEqual([]);
  });
});
