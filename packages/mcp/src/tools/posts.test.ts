import { PROFILE_FIRST } from "@pagewell/knowledge";
import { describe, expect, it } from "vitest";
import { NO_REVISION_WARNING, NOTHING_SENT_WARNING } from "../internal/answers.js";
import {
  ADMIN,
  type Item,
  itemsOf,
  postText,
  publish,
  SITE,
  type TestSite,
  testSite,
} from "../mcp.test-utils.js";

const create = (site: TestSite, translations: object[], extra: object = {}) =>
  site.call("create_draft_post", { translations, skipProfile: true, ...extra });

describe("create_draft_post", () => {
  it("is refused once while Business and voice is empty, so the AI offers the interview", async () => {
    const site = await testSite();
    expect(await site.refused("create_draft_post", { translations: [postText("en", "hours")] })).toBe(
      PROFILE_FIRST,
    );
  });

  it("answers briefly with the editor link and what a person would fix", async () => {
    const site = await testSite();
    const answer = await create(site, [{ ...postText("en", "hours"), summary: undefined }]);
    expect(answer).toMatchObject({
      status: "draft",
      changed: ["translations"],
      reviewUrl: `${ADMIN}/posts/${answer.id}`,
    });
    expect(answer.warnings).toEqual([
      "no fa translation yet",
      "en: no `summary` (one or two sentences, ≤ 160 characters)",
    ]);
  });

  it("marks a draft as featured and shows the mark when read", async () => {
    const site = await testSite();
    const answer = await create(site, [postText("en", "hours")], { featured: true });
    expect(answer.changed).toContain("featured");
    expect(await site.call("get_post", { id: answer.id })).toMatchObject({ featured: true });
    expect(itemsOf(await site.call("list_posts", {}))[0]).toMatchObject({ featured: true });
  });

  it("takes a body written as Markdown", async () => {
    const site = await testSite();
    const { body, ...text } = postText("fa", "saat");
    const answer = await create(site, [{ ...text, title: "ساعت کاری", bodyMarkdown: "**نه** صبح" }]);
    const post = await site.call("get_post", { id: answer.id });
    expect(JSON.stringify(post.translations)).toContain("نه");
  });

  it("refuses a translation with neither body nor bodyMarkdown, by field", async () => {
    const site = await testSite();
    const { body, ...text } = postText("en", "hours");
    expect(await site.refused("create_draft_post", { translations: [text], skipProfile: true })).toContain(
      "translations.0.body",
    );
  });
});

describe("update_draft_post", () => {
  it("keeps the body and the languages it was not sent", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours"), { ...postText("fa", "saat"), title: "ساعت" }]);
    const translations = [{ locale: "en", title: "Hours" }];
    const answer = await site.call("update_draft_post", {
      id: made.id,
      translations,
      baseRevision: made.updatedAt,
    });
    expect(answer).toMatchObject({ keptLanguages: ["fa"], changed: ["translations"] });
    const post = (await site.call("get_post", { id: made.id, as: "markdown" })) as Item;
    expect(post.translations[0]).toMatchObject({ title: "Hours", bodyMarkdown: "We open at nine." });
  });

  it("warns when no revision or no field was sent", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours")]);
    const answer = await site.call("update_draft_post", { id: made.id });
    expect(answer.warnings).toEqual(expect.arrayContaining([NOTHING_SENT_WARNING, NO_REVISION_WARNING]));
  });

  it("refuses a stale revision, so a person's edit is never overwritten", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours")]);
    await site.call("update_draft_post", { id: made.id, categoryId: null, baseRevision: made.updatedAt });
    site.clock.advance(1000);
    const old = "2000-01-01T00:00:00.000Z";
    expect(
      await site.refused("update_draft_post", { id: made.id, tagIds: [], baseRevision: old }),
    ).toBeTruthy();
  });

  it("refuses a new language without title and slug", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours")]);
    const text = await site.refused("update_draft_post", { id: made.id, translations: [{ locale: "fa" }] });
    expect(text).toContain("fa: a new language needs title and slug");
  });
});

describe("reading posts", () => {
  it("lists posts with the writer's name and the public address of a published one", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours")]);
    await publish(site, "post", made.id as string);
    const items = itemsOf(await site.call("list_posts", {}));
    expect(items[0]).toMatchObject({
      authorName: "Site Owner",
      status: "published",
      urls: { en: `${SITE}/en/hours/` },
    });
    expect(items[0]?.translations[0]?.body).toBeUndefined();
  });

  it("refuses an argument a read tool does not know", async () => {
    const site = await testSite();
    expect(await site.refused("list_posts", { sort: "title" })).toContain("sort");
  });

  it("searches published posts and gives the title without marks", async () => {
    const site = await testSite();
    const made = await create(site, [postText("en", "hours", "Opening hours")]);
    await publish(site, "post", made.id as string);
    const hits = (await site.call("search_content", { q: "opening" })) as unknown as { title: string }[];
    expect(hits[0]).toMatchObject({ title: "Opening hours", status: "published" });
  });
});
