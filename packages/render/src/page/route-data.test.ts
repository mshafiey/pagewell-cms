import type { Block } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { showList } from "./lists.js";
import { pageData, postRouteData } from "./route-data.js";
import { FEATURED_POSTS } from "./section-posts.js";
import { row, siteOf } from "./site.test-utils.js";

const BLOCKS = [
  { id: "B1", type: "hero", data: { heading: "Hi" } },
  { id: "B2", type: "hero", hidden: true, data: { heading: "Later" } },
  { id: "B3", type: "list-people", data: { listId: "L1" } },
  { id: "B4", type: "latest-posts", data: { count: 1 } },
] as unknown as Block[];
const page = { id: "PG1", title: "About", url: "/en/about/", isHome: false, blocks: BLOCKS };

function siteWithList(pick = false) {
  const site = siteOf("en");
  const list = {
    type: "people",
    texts: [{ locale: "en", name: "Team" }],
    entries: [{ id: "e1", texts: [{ locale: "en", name: "Ana", role: "Cook" }] }],
  } as never;
  const shown = showList("L1", list, { locale: "en", defaultLocale: "en", hrefOf: () => undefined });
  return { ...site, ctx: { ...site.ctx, lists: { L1: shown }, ...(pick && { pick }) } };
}

describe("pageData", () => {
  it("leaves hidden sections out, gives list sections their list and post sections their posts", () => {
    const data = pageData(siteWithList(), page, new Map([["", [row(1), row(2)]]]));
    const sections = data.page.sections;
    expect(sections.map((s) => s.id)).toEqual(["B1", "B3", "B4"]);
    expect(sections[1]?.list).toMatchObject({
      name: "Team",
      entries: [{ id: "e1", name: "Ana", role: "Cook" }],
    });
    expect(sections[2]?.posts).toHaveLength(1);
  });

  it("keeps hidden sections and marks every word in the editor's preview", () => {
    const data = pageData(siteWithList(true), page);
    expect(data.page.sections.map((s) => s.id)).toEqual(["B1", "B2", "B3", "B4"]);
    expect(data.page.title).not.toBe("About");
    expect(data.page.title).toContain("About");
  });
});

describe("a slider of featured posts", () => {
  const data = { fromPosts: false, featuredOnly: true, count: 2, slides: [] };
  const blocks = [{ id: "S1", type: "slider", data }] as unknown as Block[];
  const sectionsOf = (pick: boolean, rows: ReturnType<typeof row>[]) =>
    pageData(siteWithList(pick), { ...page, blocks }, new Map([[FEATURED_POSTS, rows]])).page.sections;

  it("shows the featured posts as slides, up to its count", () => {
    expect(sectionsOf(false, [row(1), row(2), row(3)])[0]?.slides).toHaveLength(2);
  });

  it("is left out for visitors when no post is featured, and stays in the editor's preview", () => {
    expect(sectionsOf(false, [])).toEqual([]);
    expect(sectionsOf(true, []).map((s) => s.id)).toEqual(["S1"]);
  });
});

describe("postRouteData", () => {
  it("gives plugin post fields under a template-safe name, never a raw Html field or a script link", () => {
    const post = { ...row(1), body: { type: "doc" as const, content: [] } };
    const fields = {
      "my-desk": { note: "<b>Date</b> fixed.", noteHtml: "<script>x</script>", url: "javascript:alert(1)" },
    };
    const data = postRouteData(siteOf("fa"), post, { tags: [], cards: [], fields });
    expect(data.post.fields).toEqual({ my_desk: { note: "<b>Date</b> fixed." } });
  });

  it("gives a list entry of a plugin field its own empty value, not the value around it", () => {
    const post = { ...row(1), body: { type: "doc" as const, content: [] } };
    const fields = { desk: { note: "Latest", corrections: [{ note: "Earlier" }, {}] } };
    const data = postRouteData(siteOf("en"), post, { tags: [], cards: [], fields });
    const desk = data.post.fields?.desk as { corrections: Record<string, unknown>[] } | undefined;
    const empty = desk?.corrections[1];
    expect(empty?.note).toBe("");
  });
});
