import type { List } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { placeMarks } from "./pick.js";
import { FEATURED_POSTS, postsWanted } from "./section-posts.js";
import { row, siteOf } from "./site.test-utils.js";
import { cardOf, listsData, postData, siteBase } from "./site-data.js";
import { themeWords, UI } from "./words.js";

describe("siteBase", () => {
  it("names every language of the site and marks the current one", () => {
    const base = siteBase(siteOf("fa"));
    expect(base.dir).toBe("rtl");
    expect(base.locales).toEqual([
      { locale: "en", name: "English", url: "/en/", current: false },
      { locale: "fa", name: "فارسی", url: "/fa/", current: true },
    ]);
    expect(base.categories).toEqual([{ id: "CAT1", name: "Walks", url: "/fa/category/walks/" }]);
  });

  it("writes the opening hours Monday first, with closed days, in the language's digits", () => {
    const site = siteOf("fa");
    const hours = siteBase({
      ...site,
      brand: { ...site.brand, hours: [{ day: 1, open: "08:00", close: "16:30" }] },
    }).hours;
    expect(hours).toHaveLength(7);
    expect(hours[0]).toEqual({ day: UI.fa.days[0], time: "۰۸:۰۰–۱۶:۳۰", closed: false });
    expect(hours[1]).toEqual({ day: UI.fa.days[1], time: UI.fa.closedDay, closed: true });
  });

  it("gives the plugins' words of the page, and none when no plugin has any", () => {
    const site = siteOf("fa");
    expect(siteBase(site).appWords).toEqual({});
    const appWords = { note_box: { heading: "x" } };
    expect(siteBase({ ...site, ctx: { ...site.ctx, appWords } }).appWords).toEqual(appWords);
  });

  it("gives themes only plain words", () => {
    const words = themeWords("en");
    expect(words.search).toBe("Search");
    expect(words.km).toBe("km");
    expect(Object.values(words).every((w) => typeof w === "string")).toBe(true);
  });
});

describe("cards", () => {
  it("makes the address, kicker and cover of a post row", () => {
    expect(cardOf(siteOf("en"), row(1))).toEqual({
      href: "/en/post-1/",
      title: "Post 1",
      summary: "Summary 1",
      publishedAt: "2026-11-01T10:00:00.000Z",
      kicker: "Walks",
      cover: { url: "/media/2026/11/a.webp", width: 800, height: 600 },
    });
  });

  it("writes the date in words of the language and links the category", () => {
    const post = postData(siteOf("fa"), row(2, { categoryId: null }));
    expect(post.date).toMatch(/[۰-۹]/);
    expect(post.category).toBeNull();
  });

  it("gives a post's words their address in the editor's preview", () => {
    const site = siteOf("en");
    const card = cardOf({ ...site, ctx: { ...site.ctx, pick: true } }, row(2));
    expect(placeMarks(`<h3>${card.title}</h3>`)).toBe('<h3 data-r="post:PT2.title">Post 2</h3>');
  });
});

describe("listsData", () => {
  const list = (off: boolean): List =>
    ({
      type: "people",
      texts: [{ locale: "en", name: "Team" }],
      entries: [
        { id: "e1", texts: [{ locale: "en", name: "Ana", roleHtml: "<b>x</b>" }] },
        { id: "e2", hidden: true, texts: [{ locale: "en", name: "Bo" }] },
      ],
      off,
    }) as unknown as List;

  it("leaves out lists that are off, hidden entries and fields that would print raw", () => {
    const lists = listsData(
      [
        { id: "L1", data: list(false) },
        { id: "L2", data: list(true) },
      ],
      "en",
      "en",
    );
    expect(Object.keys(lists)).toEqual(["L1"]);
    expect(lists.L1?.entries).toHaveLength(1);
    expect(lists.L1?.entries[0]).not.toHaveProperty("roleHtml");
  });
});

describe("postsWanted", () => {
  it("asks for featured posts apart from the newest ones", () => {
    const slider = (id: string, data: object) => ({
      id,
      type: "slider",
      data: { count: 2, slides: [], ...data },
    });
    const want = postsWanted(siteOf("en"), [
      slider("a", { fromPosts: true }),
      slider("b", { featuredOnly: true }),
      slider("c", {}),
    ] as never);
    expect([...want]).toEqual([
      ["", 8],
      [FEATURED_POSTS, 8],
    ]);
  });

  it("asks once per category for the most any section needs, and skips hidden sections", () => {
    const site = siteOf("en");
    const want = postsWanted(site, [
      { id: "a", type: "latest-posts", data: { count: 2 } },
      { id: "b", type: "latest-posts", data: { count: 5 } },
      { id: "c", type: "latest-posts", data: { count: 3, categoryId: "CAT1" } },
      { id: "d", type: "latest-posts", hidden: true, data: { count: 9, categoryId: "X" } },
    ] as never);
    expect([...want]).toEqual([
      ["", 5],
      ["CAT1", 3],
    ]);
  });
});
