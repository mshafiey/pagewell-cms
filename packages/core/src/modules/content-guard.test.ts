import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { AppError } from "../errors.js";
import type { TestDeps } from "../testing/index.js";
import { aiAs, as, contentTestDeps } from "./content.test-utils.js";
import { registerContentGuard } from "./content-guard.js";
import { createPage } from "./pages/pages.service.js";
import { createPost } from "./posts/posts.service.js";
import { createTag } from "./taxonomy/taxonomy.service.js";

let t: TestDeps;
const refuse = async () => {
  throw new AppError("conflict", "Not yet");
};

beforeEach(async () => {
  t = await contentTestDeps();
});
afterEach(() => registerContentGuard(null));

describe("content guard", () => {
  it("lets every create through while no guard is registered", async () => {
    const tag = await createTag(t.deps, as("editor"), {
      translations: [{ locale: "en", name: "Tea", slug: "tea" }],
    });
    expect(tag.id).toBeTruthy();
  });

  it("refuses new posts, pages and tags, for people and the AI, while the guard says no", async () => {
    registerContentGuard(refuse);
    const body = { type: "doc" as const, content: [] };
    await expect(
      createPost(t.deps, aiAs("editor"), { translations: [{ locale: "en", title: "A", slug: "a", body }] }),
    ).rejects.toMatchObject({ code: "conflict", message: "Not yet" });
    await expect(
      createPage(t.deps, as("owner"), {
        translations: [{ locale: "en", title: "P", slug: "p", blocks: [] }],
      }),
    ).rejects.toMatchObject({ code: "conflict" });
    await expect(
      createTag(t.deps, as("editor"), { translations: [{ locale: "en", name: "Tea", slug: "tea" }] }),
    ).rejects.toMatchObject({ code: "conflict" });
  });
});
