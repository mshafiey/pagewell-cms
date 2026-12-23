import { afterEach, describe, expect, it } from "vitest";
import { siteLocales } from "../../shared/site-languages";
import { addressAfterRename, draftToTranslations, emptyDraft } from "./term-draft";

describe("term draft", () => {
  afterEach(() => siteLocales.set(["en", "fa"]));

  it("requires the name in the site's main language only (22.11)", () => {
    siteLocales.set(["fa", "en"]);
    expect(draftToTranslations(emptyDraft()).errors).toEqual({ "fa.name": "Give it a name." });
    const fa = emptyDraft();
    fa.fa.name = "اخبار";
    expect(draftToTranslations(fa)).toEqual({
      value: [{ locale: "fa", name: "اخبار", slug: "اخبار" }],
      errors: {},
    });
  });
  it("leaves out another language that has an address but no name", () => {
    const d = emptyDraft();
    d.en = { name: "News", slug: "news" };
    d.fa = { name: "", slug: "old" };
    expect(draftToTranslations(d)).toEqual({
      value: [{ locale: "en", name: "News", slug: "news" }],
      errors: {},
    });
  });
  it("requires the main language and skips an empty other side", () => {
    expect(Object.keys(draftToTranslations(emptyDraft()).errors)).toEqual(["en.name"]);
    const d = emptyDraft();
    d.en = { name: "News", slug: "news" };
    const r = draftToTranslations(d);
    expect(r.errors).toEqual({});
    expect(r.value).toHaveLength(1);
  });
  it("makes the web address from the name when it is left empty, in the name's own script (22.10)", () => {
    const d = emptyDraft();
    d.en = { name: " Hello, World! ", slug: "" };
    d.fa.name = "اخبار روز";
    const r = draftToTranslations(d);
    expect(r.errors).toEqual({});
    expect(r.value.map((t) => t.slug)).toEqual(["hello-world", "اخبار-روز"]);
  });
  it("flags a name that no web address can be made from", () => {
    const d = emptyDraft();
    d.en = { name: "!!!", slug: "" };
    expect(Object.keys(draftToTranslations(d).errors)).toContain("en.slug");
  });
  it("lets a new address follow the name, in any language", () => {
    expect(addressAfterRename("", { name: "", slug: "" }, "اخبار روز", "fa")).toBe("اخبار-روز");
    expect(addressAfterRename("", { name: "New", slug: "new" }, "News", "en")).toBe("news");
  });
  it("never changes a saved address or one the owner typed when the name changes", () => {
    expect(addressAfterRename("news", { name: "News", slug: "news" }, "Stories", "en")).toBe("news");
    expect(addressAfterRename("", { name: "News", slug: "latest" }, "Stories", "en")).toBe("latest");
  });
  it("keeps a web address the owner typed", () => {
    const d = emptyDraft();
    d.en = { name: "News", slug: "latest" };
    expect(draftToTranslations(d).value[0]?.slug).toBe("latest");
  });
});
