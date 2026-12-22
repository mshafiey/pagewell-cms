import type { Locale } from "@pagewell/schemas";
import { describe, expect, it } from "vitest";
import { getReviewChanges, listApprovals, listPendingReviews } from "./approvals/approvals.service.js";
import { aiAs, as, contentTestDeps } from "./content.test-utils.js";
import { mainFirst } from "./main-first.js";
import { createPage, listPages, transitionPage } from "./pages/pages.service.js";
import { createPost, listPosts, transitionPost } from "./posts/posts.service.js";
import { propose } from "./proposals/proposals.service.js";
import { updateSettings } from "./settings/settings.service.js";
import { changeSite, getSiteDraft } from "./site-draft/site-draft.service.js";
import { createCategory, listCategoryTree } from "./taxonomy/taxonomy.service.js";

const LOCALES: Locale[] = ["de", "en", "fa"];
const owner = as("owner");
const every = { limit: 5, trashed: "false", ai: "false" } as const;
/** Every language in the order of the codes, never the main one first by luck. */
const inAll = <T>(more: (locale: Locale) => T) => LOCALES.map((locale) => ({ locale, ...more(locale) }));

async function siteIn(main: Locale) {
  const { deps, queries } = await contentTestDeps();
  await updateSettings(deps, owner, { locales: LOCALES, defaultLocale: main });
  return { deps, queries };
}

describe("the first translation", () => {
  it("is the main language, then the others by code", () => {
    const order = (main: string | null) => mainFirst(inAll(() => ({})).reverse(), main).map((t) => t.locale);
    expect(order("en")).toEqual(["en", "de", "fa"]);
    expect(order("fa")).toEqual(["fa", "de", "en"]);
    expect(order(null)).toEqual(["en", "de", "fa"]); // nothing stored: the default main language
  });

  it.each(["en", "fa"] as const)(
    "names a waiting post and page in lists and approvals (%s)",
    async (main) => {
      const { deps, queries } = await siteIn(main);
      const body = { type: "doc" as const, content: [] };
      const post = await createPost(deps, owner, {
        translations: inAll((l) => ({ title: `Post ${l}`, slug: `post-${l}`, body })),
      });
      const page = await createPage(deps, owner, {
        translations: inAll((l) => ({ title: `Page ${l}`, slug: `page-${l}`, blocks: [] })),
      });
      await transitionPost(deps, owner, post.id, { to: "in_review" });
      await transitionPage(deps, owner, page.id, { to: "in_review" });

      const wanted = [`Page ${main}`, `Post ${main}`];
      const titles = (items: { title: string }[]) => items.map((i) => i.title).sort();
      expect(titles((await listApprovals(deps, owner)).items)).toEqual(wanted);
      expect(titles(await listPendingReviews(deps, aiAs()))).toEqual(wanted);
      expect((await getReviewChanges(deps, owner, "post", post.id)).title).toBe(`Post ${main}`);
      expect((await listPosts(deps, owner, every)).items[0]?.translations[0]?.locale).toBe(main);
      queries.length = 0;
      expect((await listPages(deps, owner, every)).items[0]?.translations[0]?.locale).toBe(main);
      expect(queries).toHaveLength(3); // the ids, the pages, the translations: the main language costs no read
    },
  );

  it.each(["en", "fa"] as const)("names a page in the steps of the site preview (%s)", async (main) => {
    const { deps } = await siteIn(main);
    const translations = inAll((l) => ({ title: `Team ${l}`, slug: `team-${l}`, blocks: [] }));
    const id = deps.ids.newId();
    const lastStep = async () => (await getSiteDraft(deps, owner)).steps[0]?.subject;
    await changeSite(deps, owner, { changes: [{ op: "add_page", id, translations }], seen: {} });
    expect(await lastStep()).toBe(`Team ${main}`);
  });

  it("names a category and a proposed one", async () => {
    const { deps } = await siteIn("fa");
    const terms = (word: string) => inAll((l) => ({ name: `${word} ${l}`, slug: `${word}-${l}` }));
    await createCategory(deps, owner, { translations: terms("news") });
    expect((await listCategoryTree(deps, owner))[0]?.translations.map((t) => t.locale)).toEqual([
      "fa",
      "de",
      "en",
    ]);
    const data = { translations: terms("trips"), parentId: null };
    await propose(deps, aiAs(), { kind: "category", data, note: "More trips" });
    expect((await listApprovals(deps, owner)).items[0]?.title).toBe("trips fa");
  });
});
