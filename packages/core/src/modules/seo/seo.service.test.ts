import { beforeEach, describe, expect, it } from "vitest";
import { media, mediaTranslations } from "../../db/schema/index.js";
import type { TestDeps } from "../../testing/index.js";
import { aiAs, as, contentTestDeps, USER } from "../content.test-utils.js";
import { createPost, transitionPost } from "../posts/posts.service.js";
import { updateSettings } from "../settings/settings.service.js";
import { LONG_BODY_CHARS } from "./seo.rules.js";
import { getSeoHealth } from "./seo.service.js";

let t: TestDeps;
const editor = () => as("editor");
const doc = (text: string) => ({
  type: "doc" as const,
  content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
});
const longPost = (slug: string) =>
  createPost(t.deps, editor(), {
    translations: [{ locale: "en", title: "T", slug, body: doc("x".repeat(LONG_BODY_CHARS + 10)) }],
  });

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("getSeoHealth", () => {
  it("is 0 when nothing is published", async () => {
    await longPost("draft-only");
    const h = await getSeoHealth(t.deps, editor());
    expect(h.facts).toMatchObject({
      published: 0,
      photosWithoutAlt: 0,
      missingDescription: 0,
      longWithoutSummary: 0,
    });
    expect(h).toMatchObject({ score: 0, level: "getting_there" });
  });

  it("counts open tips from published content, ignoring drafts and deleted photos", async () => {
    const live = await longPost("live");
    await longPost("draft");
    await transitionPost(t.deps, editor(), live.id, { to: "published" });
    const at = t.clock.now();
    const m = { size: 1, mimeType: "image/png" as const, uploadedBy: USER, createdAt: at };
    await t.deps.db.insert(media).values([
      { id: "M1", key: "k1", filename: "a.png", ...m },
      { id: "M2", key: "k2", filename: "b.png", deletedAt: at, ...m },
    ]);
    await t.deps.db.insert(mediaTranslations).values([
      { mediaId: "M1", locale: "en", alt: " " },
      { mediaId: "M2", locale: "en", alt: "" },
    ]);
    t.queries.length = 0;
    const h = await getSeoHealth(t.deps, editor());
    expect(h.facts).toMatchObject({
      published: 1,
      photosWithoutAlt: 1,
      missingDescription: 1,
      longWithoutSummary: 1,
    });
    expect(h.score).toBe(50 + 16);
    expect(t.queries.length).toBeLessThanOrEqual(7);
  });

  it("gives points for an ownership code", async () => {
    const live = await longPost("live");
    await transitionPost(t.deps, editor(), live.id, { to: "published" });
    await updateSettings(t.deps, as("owner"), { verification: { bing: "abcdefgh12" } });
    expect((await getSeoHealth(t.deps, editor())).facts.ownershipVerified).toBe(true);
  });

  it("can be read by the AI (read only)", async () => {
    await expect(getSeoHealth(t.deps, aiAs())).resolves.toMatchObject({ score: 0 });
  });
});
