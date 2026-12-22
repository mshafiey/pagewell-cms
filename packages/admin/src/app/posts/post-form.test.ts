import type { Post } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { postForm, postWords, suggestedSlug, translationsOf, withBodies, withWords } from "./post-form";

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

describe("the form of a post", () => {
  const saved = { ...post, coverMediaId: "M1", categoryId: "C1", tagIds: ["T1"] } as unknown as Post;

  it("holds the saved words, cover and topics, and is empty for a new post", () => {
    expect(postForm(saved, ["en"])).toEqual({
      words: [english],
      cover: "M1",
      topics: { categoryId: "C1", tagIds: ["T1"] },
    });
    expect(postForm(null, ["en"])).toMatchObject({ cover: null, topics: { categoryId: null, tagIds: [] } });
  });

  it("changes the words of one language and leaves the others", () => {
    const words = postWords(post, ["en", "fa"]);
    const changed = withWords(words, 1, { title: "سلام" });
    expect(changed[0]).toBe(words[0]);
    expect(changed[1]).toMatchObject({ locale: "fa", title: "سلام" });
  });

  it("keeps the text on the screen after a save, with the other words as they were saved", () => {
    const typed = { ...english, title: " First post ", body: { ...body } };
    const [shown] = withBodies([english], [typed]);
    expect(shown?.body).toBe(typed.body);
    expect(shown?.title).toBe("First post");
    expect(withBodies([english], [])).toEqual([english]);
  });
});
