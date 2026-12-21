import { answerPreviewLink, createCategory, createPreviewLink, createTag } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { ADMIN, person, postText, type TestSite, testSite } from "../mcp.test-utils.js";

const draft = async (site: TestSite, slug: string) =>
  (await site.call("create_draft_post", { translations: [postText("en", slug)], skipProfile: true }))
    .id as string;

describe("submit_for_review", () => {
  it("sends one draft with the review link for the owner", async () => {
    const site = await testSite();
    const id = await draft(site, "hours");
    const sent = await site.call("submit_for_review", { type: "post", id, note: "Ready to publish." });
    expect(sent).toMatchObject({
      status: "in_review",
      reviewNote: { text: "Ready to publish.", byAi: true },
      reviewUrl: `${ADMIN}/approvals/review?item=post:${id}`,
      inboxUrl: `${ADMIN}/approvals`,
    });
  });

  it("sends several drafts, and one bad item does not stop the others", async () => {
    const site = await testSite();
    const id = await draft(site, "hours");
    const items = [
      { type: "post", id },
      { type: "page", id: "01J00000000000000000000099" },
    ];
    const answer = await site.call("submit_for_review", { items, note: "Both, please." });
    const results = answer.results as object[];
    expect(results[0]).toMatchObject({ id, reviewUrl: `${ADMIN}/approvals/review?item=post:${id}` });
    expect(results[1]).toHaveProperty("error");
  });
});

describe("withdraw_submission and list_pending_reviews", () => {
  it("lists what waits, and takes it back to a draft", async () => {
    const site = await testSite();
    const id = await draft(site, "hours");
    await site.call("submit_for_review", { type: "post", id, note: "Check it." });
    const pending = await site.call("list_pending_reviews");
    expect(pending.items).toContainEqual(
      expect.objectContaining({ type: "post", id, reviewUrl: `${ADMIN}/approvals/review?item=post:${id}` }),
    );
    const back = await site.call("withdraw_submission", { type: "post", id });
    expect(back).toMatchObject({ status: "draft", reviewUrl: `${ADMIN}/posts/${id}` });
    expect((await site.call("list_pending_reviews")).items).toEqual([]);
  });
});

describe("categories and tags", () => {
  it("lists the categories and suggests only existing tags named in the text", async () => {
    const site = await testSite();
    const one = (name: string, slug: string) => ({ translations: [{ locale: "en" as const, name, slug }] });
    await createCategory(site.deps, person(), one("Events", "events"));
    await createTag(site.deps, person(), one("Coffee", "coffee"));
    await createTag(site.deps, person(), one("Tea", "tea"));
    const categories = (await site.call("list_categories")) as unknown as object[];
    expect(categories).toHaveLength(1);
    const tags = (await site.call("suggest_tags", { text: "Fresh COFFEE every day" })) as unknown as {
      translations: { name: string }[];
    }[];
    expect(tags.map((t) => t.translations[0]?.name)).toEqual(["Coffee"]);
  });
});

describe("list_guest_answers", () => {
  it("reads what a guest answered about a draft, and offers no way to make a link", async () => {
    const site = await testSite();
    const id = await draft(site, "hours");
    const { path } = await createPreviewLink(site.deps, person(), {
      kind: "post",
      id,
      locale: "en",
      asksAnswer: true,
    });
    await answerPreviewLink(site.deps, path.split("/").pop() as string, {
      decision: "approve",
      note: "Looks right",
    });
    const { answers } = await site.call("list_guest_answers", { kind: "post", id });
    expect(answers).toMatchObject([{ decision: "approve", note: "Looks right" }]);
    const reply = await site.rpc("tools/list");
    const names = (reply.result as { tools: { name: string }[] }).tools.map((t) => t.name);
    expect(names.filter((n) => /preview_link|share|answer/i.test(n))).toEqual(["list_guest_answers"]);
  });
});
