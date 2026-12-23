import { describe, expect, it } from "vitest";
import { metaOf, newDraft, toInput } from "./post-draft";

describe("post draft", () => {
  it("returns null with no title", () => {
    expect(toInput(newDraft())).toBeNull();
  });

  it("builds input from filled locales only and derives a slug", () => {
    const draft = newDraft();
    draft.en = { ...draft.en, title: "Hello World" };
    const input = toInput(draft);
    expect(input?.translations).toHaveLength(1);
    expect(input?.translations[0]?.slug).toBe("hello-world");
  });

  it("gives a Persian title a Persian web address (22.10)", () => {
    const draft = newDraft();
    draft.fa = { ...draft.fa, title: "سلام دنیا ۱۲" };
    expect(toInput(draft)?.translations[0]).toMatchObject({ locale: "fa", slug: "سلام-دنیا-12" });
  });

  it("returns null when the title has nothing an address can be made of", () => {
    const draft = newDraft();
    draft.fa = { ...draft.fa, title: "!!!" };
    expect(toInput(draft)).toBeNull();
  });

  it("sends category, tags and cover image with the translations", () => {
    const draft = newDraft();
    draft.en = { ...draft.en, title: "Hi" };
    const id = "01HZX3K8Q2W5E7R9T1Y3V5A7B9";
    const input = toInput(draft, { ...metaOf(), categoryId: id, tagIds: [id] });
    expect(input).toMatchObject({ categoryId: id, tagIds: [id], coverMediaId: null });
  });
});
