import type { Post } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { postWords, suggestedSlug, translationsOf } from "./post-form";

const body = { type: "doc" as const, content: [] };
const english = { locale: "en" as const, title: "First post", slug: "first-post", body };
const post = { translations: [english] } as unknown as Post;

describe("the words of a post", () => {
  it("have a part for each site language, then for one only the post still has", () => {
    expect(postWords(null, ["en", "fa"]).map((w) => w.locale)).toEqual(["en", "fa"]);
    const words = postWords(post, ["de"]);
    expect(words.map((w) => w.locale)).toEqual(["de", "en"]);
    expect(words[1]).toBe(english);
  });

  it("leave out a language nobody wrote in and make a missing address from the title", () => {
    const [en, fa] = postWords(null, ["en", "fa"]);
    if (!en || !fa) throw new Error("two parts expected");
    const { translations, problem } = translationsOf([{ ...en, title: " Hello, World " }, fa], null);
    expect(translations).toEqual([{ ...en, title: "Hello, World", slug: "hello-world" }]);
    expect(problem).toBeNull();
    expect(suggestedSlug({ ...fa, title: "سلام دنیا" })).toBe("سلام-دنیا");
  });

  it("turn a line break in a one-line text into a space", () => {
    const words = { ...english, summary: "One\ntwo \n\n three\n", seoDescription: "a\nb" };
    expect(translationsOf([words], post).translations[0]).toMatchObject({
      summary: "One two three",
      seoDescription: "a b",
    });
  });

  it("name the language that has text but no title, or a title without a letter", () => {
    const [en] = postWords(null, ["en"]);
    if (!en) throw new Error("one part expected");
    expect(translationsOf([{ ...en, summary: "Only this" }], null).problem).toBe("en");
    expect(translationsOf([{ ...en, title: "!!!" }], null).problem).toBe("en");
  });

  it("never drop a saved language because its words were deleted", () => {
    const emptied = { ...english, title: "", slug: "" };
    expect(translationsOf([emptied], post).problem).toBe("en");
  });
});
