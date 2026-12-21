import { beforeEach, describe, expect, it } from "vitest";
import { media, mediaTranslations } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, contentTestDeps, USER } from "../content.test-utils.js";
import { createPost, transitionPost } from "../posts/posts.service.js";
import { updateSettings } from "../settings/settings.service.js";
import { checkSeoGaps, getSeoOverview } from "./seo.audit.js";
import { LONG_BODY_CHARS } from "./seo.rules.js";

// The SEO state and gaps the owner's AI reads: live content only, codes never shown.

let t: TestDeps;
const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});
async function post(slug: string, title: string, live: boolean) {
  const made = await createPost(t.deps, as("editor"), {
    translations: [{ locale: "fa", title, slug, body: doc("x".repeat(LONG_BODY_CHARS + 10)) }],
  });
  if (live) await transitionPost(t.deps, as("editor"), made.id, { to: "published" });
  return made;
}

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("SEO for the AI", () => {
  it("names which ownership codes are set and the AI access, never the codes", async () => {
    await updateSettings(t.deps, as("owner"), {
      verification: { google: "google-code-123" },
      aiAccess: { search: false, training: false },
    });
    const seo = await getSeoOverview(t.deps, aiAs("editor"));
    expect(seo.ownershipCodes).toEqual({ google: true, bing: false });
    expect(seo.aiAccess).toEqual({ search: false, training: false });
    expect(JSON.stringify(seo)).not.toContain("google-code-123");
  });

  it("lists the live posts and photos behind each gap, not drafts", async () => {
    const live = await post("baran", "باران", true);
    await post("draft", "پیش‌نویس", false);
    const at = t.clock.now();
    await t.deps.db.insert(media).values({
      id: "M1",
      key: "k1",
      filename: "sea.png",
      size: 1,
      mimeType: "image/png",
      uploadedBy: USER,
      createdAt: at,
    });
    await t.deps.db.insert(mediaTranslations).values({ mediaId: "M1", locale: "en", alt: "" });
    const { gaps } = await checkSeoGaps(t.deps, aiAs("editor"));
    const item = { type: "post", id: live.id, language: "fa", title: "باران" };
    expect(gaps).toEqual([
      { kind: "no_ownership_code", count: 1, items: [] },
      { kind: "missing_description", count: 1, items: [item] },
      { kind: "long_without_summary", count: 1, items: [item] },
      {
        kind: "photo_without_alt",
        count: 1,
        items: [{ type: "media", id: "M1", language: "en", title: "sea.png" }],
      },
    ]);
  });

  it("says when nothing is published", async () => {
    const { gaps } = await checkSeoGaps(t.deps, aiAs("editor"));
    expect(gaps.map((g) => g.kind)).toEqual(["nothing_published", "no_ownership_code"]);
  });
});
