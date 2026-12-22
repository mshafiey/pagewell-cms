import { pages, pageTranslations } from "@pagewell/core/db";
import { createPluginRegistry, definePlugin } from "@pagewell/core/plugins";
import { describe, expect, it } from "vitest";
import { pageText, postText, testSite, USER } from "../mcp.test-utils.js";

// A page or post slug may not be the first address word of an app's pages (ADR 0042).

const fields = { safeParse: (v: unknown) => ({ success: true as const, data: v }) };
createPluginRegistry([
  definePlugin({
    ...{ id: "beach", version: "1.0.0", requires: "^0.1.0", plan: "free" },
    about: { name: "Beach", what: "Shells.", adds: "a shell list.", icon: "grid" },
    permissions: [
      { permission: "beach:edit", roles: ["owner"] },
      { permission: "beach:publish", roles: ["owner"] },
    ],
    setup(ctx) {
      ctx.contentTypes.register({
        ...{ name: "shell", label: "Shells", fields, edit: "beach:edit", publish: "beach:publish" },
        page: { base: "shells", view: async () => ({ title: "Shell", data: {} }), template: "<h1></h1>" },
      });
    },
  }),
]);

describe("app addresses", () => {
  it("refuses a new page or post at an app's address and says why", async () => {
    const site = await testSite();
    const page = await site.refused("create_draft_page", {
      translations: [pageText("fa", "shells")],
      skipProfile: true,
    });
    expect(page).toContain('"shells" belongs to the Shells pages of an app');
    const post = await site.refused("create_draft_post", {
      translations: [postText("en", "shells")],
      skipProfile: true,
    });
    expect(post).toContain("Pick another slug");
  });

  it("warns on a page that had the address before the app came, and lists the addresses", async () => {
    const site = await testSite();
    const at = site.clock.now();
    const id = "01J00000000000000000000077";
    await site.deps.db.insert(pages).values({ id, authorId: USER, updatedAt: at, createdAt: at });
    const text = { ...pageText("en", "shells"), pageId: id };
    await site.deps.db.insert(pageTranslations).values(text);
    const answer = await site.call("update_draft_page", {
      id,
      baseRevision: at,
      translations: [{ ...pageText("en", "shells"), title: "Our shells" }],
    });
    expect(answer.warnings).toContainEqual(expect.stringMatching(/^en: The address "shells" belongs/));
    const summary = await site.call("get_site_info", { part: "summary" });
    expect(summary.appAddresses).toEqual([{ address: "/{language}/shells/", shows: "Shells" }]);
  });

  it("lists an installed app that is off, so the AI can tell the owner about it", async () => {
    const site = await testSite();
    const summary = await site.call("get_site_info", { part: "summary" });
    expect(summary.apps).toEqual([{ name: "Beach", what: "Shells.", adds: "a shell list.", on: false }]);
    expect(summary.appsNote).toContain("Only the owner or an admin");
  });
});
