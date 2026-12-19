import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Actor } from "../../actor.js";
import { contentTestDeps, USER } from "../content.test-utils.js";
import { createPage } from "../pages/pages.service.js";
import { submitForReview } from "../review/review.service.js";
import { getReviewChanges, listApprovals } from "./approvals.service.js";

// The approvals inbox shows each kind only to someone who may approve it.
const testEnv = async () => {
  const t = await contentTestDeps();
  return { ...t, advance: (ms: number) => t.clock.advance(ms), dispose: () => {} };
};
let env: Awaited<ReturnType<typeof testEnv>>;
const person = (role: Actor["role"]): Actor => ({ type: "user", userId: USER, role });
const ai = (): Actor => ({ type: "ai", userId: USER, role: "owner", clientId: "c" });

beforeAll(async () => {
  env = await testEnv();
}, 30_000);
afterAll(() => env?.dispose());

describe("listApprovals", () => {
  it("shows the AI's page with its note to an editor; an author and the AI get no list", async () => {
    const input = { translations: [{ locale: "en" as const, title: "About", slug: "about", blocks: [] }] };
    const page = await createPage(env.deps, ai(), input);
    await submitForReview(env.deps, ai(), { type: "page", id: page.id, note: "Please publish" });

    const list = await listApprovals(env.deps, person("editor"));
    expect(list.more).toBe(false);
    expect(list.items).toMatchObject([{ type: "page", id: page.id, title: "About", note: "Please publish" }]);
    // Never published, so the review view calls it new.
    const changes = await getReviewChanges(env.deps, person("editor"), "page", page.id);
    expect(changes).toMatchObject({ isNew: true, status: "in_review", title: "About" });
    expect(changes.languages[0]?.changes[0]).toEqual({
      label: "Title",
      kind: "new",
      before: [],
      after: ["About"],
    });
    for (const actor of [person("author"), ai()]) {
      await expect(listApprovals(env.deps, actor)).rejects.toMatchObject({ code: "forbidden" });
    }
  });
});
