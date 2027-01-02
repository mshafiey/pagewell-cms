// Test-only: a small site with something in every table of an export, its export file, and an empty site to fill.
import { STARTER_THEME } from "@pagewell/render";
import type { Locale, SiteExport } from "@pagewell/schemas";
import * as schema from "../../db/schema/index.js";
import { definePlugin } from "../../plugins/contract.js";
import { anything, tiny, titled } from "../../plugins/plugins.test-utils.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import type { TestDeps } from "../../testing/index.js";
import { updateBusinessProfile } from "../business/business.service.js";
import { contentTestDeps, OTHER, USER } from "../content.test-utils.js";
import { updateSettings } from "../settings/settings.service.js";
import { applySiteDraft } from "../site-draft/apply.service.js";
import { createSiteEnv, owner } from "../site-draft/site-draft.test-utils.js";
import { runWeeklyBackup } from "./backup.service.js";

export const testId = (n: number) => `01JD0000000000000000000${String(n).padStart(3, "0")}`;
export const CATEGORY = testId(1);
export const TAG = testId(2);
export const PHOTO = testId(3);
export const LIST = testId(4);
export const LIVE_POST = testId(5);
export const LATER_POST = testId(6);
export const ITEM = testId(7);
export const PHOTO_KEY = "media/2026/01/01jd0000000000000000000003.webp";
const T0 = "2026-01-02T00:00:00.000Z";
const T1 = "2026-02-02T00:00:00.000Z";

/** The app of the test site: an item type with a server-only field, fields on posts, own settings. */
export const plugins = createPluginRegistry([
  definePlugin({
    ...tiny("shelf"),
    permissions: [],
    settings: anything,
    setup(ctx) {
      ctx.contentTypes.register({
        ...{ name: "book", label: "Books", fields: titled, edit: "posts:edit", publish: "posts:publish" },
        page: {
          base: "books",
          view: async ({ item }) => ({ title: item.data.title, data: {} }),
          template: "<h1>{{item.title}}</h1>",
          search: (data) => ({ title: data.title, text: data.title }),
        },
      });
      ctx.postFields.add({
        label: "Extra title",
        description: "A second title",
        schema: titled,
        fields: [{ key: "title", label: "Title", kind: "text" }],
      });
    },
  }),
]);

const text = (words: string) => ({
  type: "doc" as const,
  content: [
    { type: "paragraph" as const, content: [{ type: "text" as const, text: words }] },
    { type: "image" as const, attrs: { mediaId: PHOTO, alt: "A shelf" } },
  ],
});
const words = (postId: string, locale: Locale, title: string, slug: string) => ({
  ...{ postId, locale, title, slug, summary: null, body: text(`${title} body`) },
  ...{ seoTitle: null, seoDescription: null },
});

async function addTerms({ db }: TestDeps["deps"]) {
  await db.insert(schema.categories).values({ id: CATEGORY, icon: "news", color: "mint" });
  await db
    .insert(schema.categoryTranslations)
    .values({ categoryId: CATEGORY, locale: "en", name: "Stories", slug: "stories" });
  await db.insert(schema.tags).values({ id: TAG });
  await db.insert(schema.tagTranslations).values({ tagId: TAG, locale: "fa", name: "کتاب", slug: "کتاب" });
}

async function addPosts({ db }: TestDeps["deps"]) {
  await db.insert(schema.media).values({
    ...{ id: PHOTO, key: PHOTO_KEY, filename: "shelf.webp", mimeType: "image/webp", size: 16 },
    ...{ width: 800, height: 600, variants: [480], uploadedBy: USER, createdAt: T0 },
  });
  await db.insert(schema.mediaTranslations).values({ mediaId: PHOTO, locale: "en", alt: "A shelf" });
  await db.insert(schema.posts).values([
    {
      ...{ id: LIVE_POST, status: "published", authorId: OTHER, publishedAt: T0, createdAt: T0 },
      ...{ updatedAt: T0, categoryId: CATEGORY, coverMediaId: PHOTO, featured: true },
    },
    { id: LATER_POST, status: "scheduled", authorId: USER, publishAt: T1, createdAt: T0, updatedAt: T0 },
  ]);
  await db
    .insert(schema.postTranslations)
    .values([
      words(LIVE_POST, "en", "Lantern", "lantern"),
      words(LIVE_POST, "fa", "فانوس", "فانوس"),
      words(LATER_POST, "en", "Later", "later"),
    ]);
  await db.insert(schema.postTags).values({ postId: LIVE_POST, tagId: TAG });
}

async function addRest({ db }: TestDeps["deps"]) {
  await db
    .insert(schema.redirects)
    .values({ id: testId(8), fromPath: "/old", toPath: "/en/about/", createdAt: T0 });
  await db.insert(schema.themes).values({
    ...{ id: "live", name: "Calm", files: { ...STARTER_THEME }, updatedAt: T0 },
  });
  await db.insert(schema.formMessages).values({
    ...{ id: testId(9), name: "Visitor", email: "visitor@example.test", message: "Hello", locale: "en" },
    ...{ ipHash: "hash", createdAt: T0 },
  });
  await db.insert(schema.items).values({
    ...{ id: ITEM, type: "shelf:book", locale: "en", slug: "atlas", draft: { title: "Atlas two" } },
    ...{ published: { title: "Atlas" }, publishedAt: T0, createdBy: USER, createdAt: T0 },
    ...{ updatedBy: OTHER, updatedAt: T0 },
  });
  await db
    .insert(schema.postPluginFields)
    .values({ postId: LIVE_POST, pluginId: "shelf", data: { title: "Second" }, updatedAt: T0 });
}

/** A live site with two languages, two pages and a menu (`createSiteEnv`) and a row in every other table. */
export async function fullSite() {
  const site = await createSiteEnv();
  const { step } = await site.change([
    {
      op: "add_list",
      id: LIST,
      type: "prices",
      texts: { en: { name: "Our prices" }, fa: { name: "قیمت‌ها" } },
    },
  ]);
  await applySiteDraft(site.deps, owner, step);
  await addTerms(site.deps);
  await addPosts(site.deps);
  await addRest(site.deps);
  await updateSettings(site.deps, owner, {
    plugins: { shelf: "on" },
    pluginSettings: { shelf: { perPage: 5 } },
  });
  await updateBusinessProfile(site.deps, owner, { texts: [{ locale: "en", about: "A made-up shop." }] });
  return site;
}

/** The export file of a site, as the weekly backup writes it. */
export async function exportOf(t: Pick<TestDeps, "deps" | "storage">): Promise<SiteExport> {
  const { key } = await runWeeklyBackup(t.deps);
  return JSON.parse(new TextDecoder().decode(t.storage.files.get(key)?.body)) as SiteExport;
}

/** A new site with its owner (the same id as the old one's) and a second account, and nothing else. */
export async function emptySite(): Promise<TestDeps> {
  const t = await contentTestDeps();
  await t.deps.db.insert(schema.userRoles).values({ userId: USER, roleId: "owner" });
  return t;
}
