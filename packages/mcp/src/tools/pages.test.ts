import { describe, expect, it } from "vitest";
import {
  ADMIN,
  blockId,
  type Item,
  itemsOf,
  pageText,
  publish,
  SITE,
  type TestSite,
  testSite,
} from "../mcp.test-utils.js";

const create = (site: TestSite, translations: object[]) =>
  site.call("create_draft_page", { translations, skipProfile: true });

describe("create_draft_page", () => {
  it("answers with the editor link and the missing language", async () => {
    const site = await testSite();
    const answer = await create(site, [pageText("en", "about")]);
    expect(answer).toMatchObject({ status: "draft", reviewUrl: `${ADMIN}/pages/${answer.id}` });
    expect(answer.warnings).toEqual(["no fa translation yet"]);
  });

  it("warns about missing SEO texts, very old dates and unknown categories", async () => {
    const site = await testSite();
    const blocks = [
      {
        id: blockId(),
        type: "latest-posts",
        data: { heading: "Latest", categoryId: "01J00000000000000000000099" },
      },
      { id: blockId(), type: "notes-list", data: { items: [{ date: "0026-01-01", title: "Start" }] } },
    ];
    const text = { locale: "fa", title: "درباره", slug: "darbare", blocks };
    const answer = await create(site, [text]);
    const warnings = answer.warnings as string[];
    expect(warnings).toContainEqual(expect.stringMatching(/^fa: there is no category with id/));
    expect(warnings).toContainEqual(expect.stringMatching(/^fa: 0026-01-01 is a very old date/));
    expect(warnings).toContainEqual(expect.stringMatching(/^fa: no `seoTitle`/));
    expect(warnings).toContainEqual(expect.stringMatching(/^fa: no `seoDescription`/));
  });
});

describe("update_draft_page", () => {
  it("changes one block by id and keeps the others", async () => {
    const site = await testSite();
    const made = await create(site, [pageText("en", "about")]);
    const page = (await site.call("get_page", { id: made.id })) as Item;
    const hero = page.translations[0]?.blocks[0] as Item;
    const changes = [{ op: "update_block", locale: "en", id: hero.id, data: { heading: "Welcome" } }];
    const answer = await site.call("update_draft_page", {
      id: made.id,
      changes,
      baseRevision: made.updatedAt,
    });
    expect(answer.changed).toEqual(["changes"]);
    const outline = await site.call("get_page", { id: made.id, as: "outline" });
    expect(JSON.stringify(outline)).toContain("Welcome");
  });

  it("refuses translations and changes together", async () => {
    const site = await testSite();
    const made = await create(site, [pageText("en", "about")]);
    const text = await site.refused("update_draft_page", {
      id: made.id,
      translations: [pageText("en", "about")],
      changes: [{ op: "remove_block", locale: "en", id: blockId() }],
    });
    expect(text).toContain("not both");
  });
});

describe("list_pages", () => {
  it("gives a published page its public address per language", async () => {
    const site = await testSite();
    const made = await create(site, [pageText("en", "home")]);
    await publish(site, "page", made.id as string);
    const items = itemsOf(await site.call("list_pages", {}));
    expect(items[0]).toMatchObject({ status: "published", urls: { en: `${SITE}/en/home/` } });
  });
});
