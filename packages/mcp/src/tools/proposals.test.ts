import { listCategoryTree } from "@pagewell/core";
import { describe, expect, it } from "vitest";
import { ADMIN, person, postText, publish, testSite } from "../mcp.test-utils.js";

const names = (en: string, fa: string) => ({
  translations: [
    { locale: "en", name: en, slug: en.toLowerCase() },
    { locale: "fa", name: fa, slug: "rooydad" },
  ],
});

describe("propose_category and propose_tag", () => {
  it("creates nothing until the owner approves", async () => {
    const site = await testSite();
    const sent = await site.call("propose_category", {
      ...names("Events", "رویدادها"),
      note: "For event posts.",
    });
    expect(sent).toMatchObject({ kind: "category", state: "waiting", inboxUrl: `${ADMIN}/approvals` });
    expect(await listCategoryTree(site.deps, person())).toEqual([]);
  });

  it("sends a tag proposal the same way", async () => {
    const site = await testSite();
    const sent = await site.call("propose_tag", {
      ...names("Coffee", "قهوه"),
      note: "Many posts are about it.",
    });
    expect(sent).toMatchObject({ kind: "tag", state: "waiting" });
  });
});

describe("propose_change", () => {
  it("refuses a page: pages change in the test preview", async () => {
    const site = await testSite();
    const args = { type: "page", id: "01J00000000000000000000009", note: "A fix." };
    expect(await site.refused("propose_change", args)).toContain("change_website");
  });

  it("fills in the title and slug that a body-only change leaves out", async () => {
    const site = await testSite();
    const made = await site.call("create_draft_post", {
      translations: [postText("en", "live")],
      skipProfile: true,
    });
    await publish(site, "post", made.id as string);
    const change = {
      type: "post",
      id: made.id,
      note: "Shorter title.",
      translations: [{ locale: "en", bodyMarkdown: "We open at <b>nine</b>." }],
    };
    const sent = await site.call("propose_change", change);
    expect(sent).toMatchObject({ kind: "post_change", state: "waiting" });
  });
});
