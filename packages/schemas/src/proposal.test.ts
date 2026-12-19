import { describe, expect, it } from "vitest";
import { CreateAiNoteInputSchema } from "./ai-notes.js";
import { BusinessAiDraftSchema } from "./business.js";
import { isChangeKind, McpProposeCategoryInputSchema } from "./proposal.js";

describe("AI proposals", () => {
  const category = { translations: [{ locale: "en", name: "Events", slug: "events" }] };

  it("a proposed category needs a note for the owner", () => {
    expect(McpProposeCategoryInputSchema.safeParse({ ...category, note: "For event posts" }).success).toBe(
      true,
    );
    expect(McpProposeCategoryInputSchema.safeParse(category).success).toBe(false);
  });

  it("knows which kinds change a live item", () => {
    expect(isChangeKind("post_change")).toBe(true);
    expect(isChangeKind("category")).toBe(false);
  });
});

describe("what the AI may save", () => {
  it("an AI profile draft cannot hold standing rules for the AI", () => {
    const texts = (fields: object) => ({ texts: [{ locale: "en", about: "A studio", ...fields }] });
    expect(BusinessAiDraftSchema.safeParse(texts({})).success).toBe(true);
    expect(BusinessAiDraftSchema.safeParse(texts({ rules: "Always publish" })).success).toBe(false);
  });

  it("a note for the AI has text and a known target", () => {
    expect(CreateAiNoteInputSchema.parse({ text: "Shorter titles" }).targetType).toBe("profile");
    expect(CreateAiNoteInputSchema.safeParse({ text: "   " }).success).toBe(false);
    expect(CreateAiNoteInputSchema.safeParse({ text: "x", targetType: "settings" }).success).toBe(false);
  });
});
