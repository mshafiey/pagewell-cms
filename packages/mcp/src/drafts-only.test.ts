import { getPage, getPost, getSettings } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { REFUSAL } from "./call-tool.js";
import { pageText, postText, publish, testSite } from "./mcp.test-utils.js";
import { CORE_TOOLS } from "./tools/index.js";

// ADR 0007: the owner's AI writes drafts only. It never publishes, unpublishes, deletes or changes settings,
// even when the person behind it is the owner.

const FORBIDDEN_WORDS = /publish|delete|remove|trash|restore|schedule|setting|role|user|plugin|redirect/;

describe("an AI tool cannot publish, delete or change settings", () => {
  it("has no core tool whose name publishes, deletes or changes settings", () => {
    for (const t of CORE_TOOLS) expect(t.name).not.toMatch(FORBIDDEN_WORDS);
  });

  it("says plainly what to do when the AI asks for such a tool", async () => {
    const site = await testSite();
    for (const name of ["publish_post", "delete_page", "update_settings", "trash_post", "change_user_role"]) {
      expect(await site.refused(name, { id: "01J00000000000000000000009" })).toBe(REFUSAL);
    }
  });

  it("keeps a new post a draft even when the AI sends a status", async () => {
    const site = await testSite();
    const answer = await site.call("create_draft_post", {
      translations: [postText("en", "hours")],
      status: "published",
      publishedAt: "2026-01-01T00:00:00.000Z",
      skipProfile: true,
    });
    expect(answer.status).toBe("draft");
    expect(answer.warnings).toContainEqual(expect.stringMatching(/^ignored: status, publishedAt/));
    expect((await getPost(site.deps, site.actor, answer.id as string)).publishedAt).toBeNull();
  });

  it("sends a draft for review without publishing it", async () => {
    const site = await testSite();
    const post = await site.call("create_draft_post", {
      translations: [postText("en", "hours")],
      skipProfile: true,
    });
    const sent = await site.call("submit_for_review", {
      type: "post",
      id: post.id,
      note: "Please publish it.",
    });
    expect(sent.status).toBe("in_review");
  });

  it("changes no published post, published page or setting through any write tool", async () => {
    const site = await testSite();
    const post = await site.call("create_draft_post", {
      translations: [postText("en", "live")],
      skipProfile: true,
    });
    const page = await site.call("create_draft_page", {
      translations: [pageText("en", "about")],
      skipProfile: true,
    });
    await publish(site, "post", post.id as string);
    await publish(site, "page", page.id as string);
    const before = {
      post: await getPost(site.deps, site.actor, post.id as string),
      page: await getPage(site.deps, site.actor, page.id as string),
      settings: (await getSettings(site.deps)).settings,
    };
    await site.refused("update_draft_post", {
      id: post.id,
      translations: [{ locale: "en", title: "Changed" }],
    });
    await site.refused("update_draft_page", { id: page.id, translations: [pageText("en", "about")] });
    await site.refused("submit_for_review", { type: "post", id: post.id, note: "Unpublish it." });
    await site.refused("withdraw_submission", { type: "page", id: page.id });
    expect(await getPost(site.deps, site.actor, post.id as string)).toEqual(before.post);
    expect(await getPage(site.deps, site.actor, page.id as string)).toEqual(before.page);
    expect((await getSettings(site.deps)).settings).toEqual(before.settings);
  });

  it("gives a live post's change to the owner as a proposal, not as an edit", async () => {
    const site = await testSite();
    const post = await site.call("create_draft_post", {
      translations: [postText("en", "live")],
      skipProfile: true,
    });
    await publish(site, "post", post.id as string);
    const change = { type: "post", id: post.id, translations: [{ locale: "en", title: "Opening times" }] };
    const sent = await site.call("propose_change", { ...change, note: "A clearer title." });
    expect(sent).toMatchObject({ kind: "post_change", state: "waiting" });
    const live = await getPost(site.deps, site.actor, post.id as string);
    expect(live.translations[0]?.title).toBe("Opening hours");
  });
});
