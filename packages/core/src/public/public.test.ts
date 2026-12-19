import { describe, expect, it } from "vitest";
import { as, contentTestDeps } from "../modules/content.test-utils.js";
import { createPost, transitionPost, updatePost } from "../modules/posts/posts.service.js";
import { registerSearchIndex } from "../modules/search/search.index.js";
import * as publicEntry from "./index.js";

/** The only writes the public side may do. */
const PUBLIC_WRITES = ["submitContact", "submitNewsletter"];
/** Pure helpers whose names start like a write. */
const NOT_WRITES = new Set(["createLogger", "createPublicDeps"]);
const WRITE_VERB =
  /^(add|apply|approve|change|complete|create|decide|delete|empty|insert|issue|publish|purge|register|remove|replace|reset|restore|revoke|save|set|transition|trash|update|upload)/;

describe("@pagewell/core/public", () => {
  it("exports no write besides the two public forms", () => {
    const writes = Object.keys(publicEntry).filter(
      (name) => !NOT_WRITES.has(name) && (WRITE_VERB.test(name) || name.startsWith("submit")),
    );
    expect(writes.sort()).toEqual(PUBLIC_WRITES);
  });

  it("shows the published version of a post, never a newer draft save, within the query budget", async () => {
    const t = await contentTestDeps();
    registerSearchIndex(t.deps);
    const editor = as("editor");
    const body = (text: string) => ({
      type: "doc" as const,
      content: [{ type: "paragraph" as const, content: [{ type: "text" as const, text }] }],
    });
    const post = await createPost(t.deps, editor, {
      translations: [{ locale: "en", title: "Live title", slug: "hello", body: body("live words") }],
    });
    await transitionPost(t.deps, editor, post.id, { to: "published" });
    await transitionPost(t.deps, editor, post.id, { to: "draft" });
    await updatePost(t.deps, editor, post.id, {
      translations: [{ locale: "en", title: "Draft title", slug: "hello", body: body("draft words") }],
    });
    expect(await publicEntry.findLivePost(t.deps, "en", "hello")).toBeUndefined();
    expect((await publicEntry.searchContent(t.deps, { q: "draft" })).items).toEqual([]);

    await transitionPost(t.deps, editor, post.id, { to: "published" });
    t.queries.length = 0;
    // What a post page reads for one visitor request.
    await publicEntry.readSiteVersion(t.deps);
    await publicEntry.loadStoredSettings(t.deps);
    const found = await publicEntry.findLivePost(t.deps, "en", "hello");
    await publicEntry.listLiveTags(t.deps, "en", found?.id ?? "");
    await publicEntry.listLiveSlugs(t.deps, "post", found?.id ?? "");
    await publicEntry.findSiteMenus(t.deps, "en");
    await publicEntry.listLiveMedia(t.deps, "en", publicEntry.bodyMediaIds(found?.body.content));
    await publicEntry.listLiveNeighbours(t.deps, "en", found?.publishedAt ?? "");
    expect(found?.title).toBe("Draft title");
    expect(t.queries).toHaveLength(8);
  });
});
