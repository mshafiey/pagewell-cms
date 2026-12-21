import { eq } from "drizzle-orm";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { pages } from "../../db/schema/index.js";
import { transitionPage } from "../pages/pages.service.js";
import { answerPreviewLink, openAnswerLink } from "../preview-links/preview-links.answer.js";
import { createPreviewLink } from "../preview-links/preview-links.service.js";
import { applySiteDraft } from "./apply.service.js";
import { createSiteEnv, owner, type SiteEnv } from "./site-draft.test-utils.js";

let env: SiteEnv;
beforeEach(async () => {
  env = await createSiteEnv();
}, 30_000);
afterEach(() => env?.dispose());

describe("Apply and guest links", () => {
  it("ends the guest links of a draft page it makes live, and they stay gone back in draft", async () => {
    const id = env.about.id;
    const { step } = await env.change([{ op: "set_page", page: id, locale: "en", fields: { title: "New" } }]);
    // The services refuse an apply over a page that changed since the step, so the page is made a draft
    // straight in its row, keeping `updated_at`: this checks the apply's own cleanup alone.
    await env.deps.db.update(pages).set({ status: "draft" }).where(eq(pages.id, id));
    const { path } = await createPreviewLink(env.deps, owner, {
      kind: "page",
      id,
      locale: "en",
      asksAnswer: true,
    });
    const token = path.split("/").pop() as string;
    expect(await openAnswerLink(env.deps, token)).not.toBeNull();
    env.advance(1000);
    await applySiteDraft(env.deps, owner, step);
    await transitionPage(env.deps, owner, id, { to: "draft" });
    expect(await openAnswerLink(env.deps, token)).toBeNull();
    expect(await answerPreviewLink(env.deps, token, { decision: "approve" })).toBeNull();
  });
});
