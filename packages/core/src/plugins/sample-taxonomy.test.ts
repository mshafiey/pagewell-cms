import type { Locale } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { posts, postTags, tagTranslations, userRoles, users } from "../db/schema/index.js";
import { registerContentGuard } from "../modules/content-guard.js";
import { findLiveHomePage } from "../modules/live/live.items.js";
import { assertNoSandbox } from "../modules/sandbox/sandbox.guard.js";
import { startSandbox, stopSandbox } from "../modules/sandbox/sandbox.service.js";
import { testSamples, testSites } from "../modules/sandbox/sandbox.test-utils.js";
import { createTestDeps } from "../testing/index.js";
import type { PluginContext, PluginSampleCategory, PluginSamplePost } from "./contract.js";
import { owner, USER, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { checkSampleSlugs } from "./sample-content.js";
import { sampleCategoryRef } from "./sample-refs.js";
import { pluginSamples } from "./samples.js";

// Core categories and tags a plugin ships for the sample site (ADR 0099).

const per = <T>(make: (locale: Locale) => T): Record<Locale, T> => ({
  en: make("en"),
  fa: make("fa"),
  de: make("de"),
});
const term = (slug: string) => per((l) => ({ name: `${slug} ${l}`, slug }));
const category = (n: number, slug: string, extra: Partial<PluginSampleCategory> = {}) => ({
  ref: sampleCategoryRef(n),
  t: term(slug),
  ...extra,
});
const post = (slug: string, extra: Partial<PluginSamplePost> = {}): PluginSamplePost => ({
  key: slug,
  daysAgo: 1,
  t: per(() => ({ title: slug, slug, summary: "Short.", body: { type: "doc", content: [] } })),
  ...extra,
});
const plugin = (id: string, slug: string) =>
  withSetup(id, (ctx: PluginContext) => {
    const ref = sampleCategoryRef(1);
    ctx.samples.categories([category(1, slug, { icon: "city", color: "violet" })]);
    ctx.samples.tags([{ key: "council", t: term(`${slug}-council`) }]);
    ctx.samples.posts([post(`${slug}-story`, { category: ref, tags: ["council"] })]);
    const blocks = [{ type: "latest-posts", data: { heading: slug, categoryId: ref } }];
    ctx.samples.pages([
      { key: "front", home: true, t: per(() => ({ title: "F", slug: `${slug}-front`, blocks })) },
    ]);
  });
const make = (setup: (ctx: PluginContext) => void) => () => createPluginRegistry([withSetup("deskx", setup)]);

beforeAll(() => registerContentGuard(assertNoSandbox));
afterAll(() => registerContentGuard(null));

describe("plugin sample categories and tags", () => {
  it("load with the posts and blocks of their own plugin, and leave with the sample", async () => {
    const t = await createTestDeps();
    const { db } = t.deps;
    await db.insert(users).values({ id: USER, username: "o", displayName: "O", createdAt: t.clock.now() });
    await db.insert(userRoles).values({ userId: USER, roleId: "owner" });
    const registry = createPluginRegistry([plugin("deskx", "desk-one"), plugin("desky", "desk-two")]);
    const on = pluginSamples(registry, { deskx: "on", desky: "on" });
    await startSandbox(t.deps, owner, "personal", testSamples, on);

    const terms = await db.query.categoryTranslations.findMany();
    const idOf = (slug: string) => terms.find((c) => c.slug === slug)?.categoryId;
    const [home] = await findLiveHomePage(t.deps);
    expect(home?.blocks[0]?.data).toMatchObject({ categoryId: idOf("desk-one") });
    const stories = await db.query.postTranslations.findMany();
    const storyId = stories.find((s) => s.slug === "desk-two-story")?.postId;
    const story = (await db.select().from(posts)).find((p) => p.id === storyId);
    expect(story?.categoryId).toBe(idOf("desk-two"));
    const tag = (await db.select().from(tagTranslations)).find((x) => x.slug === "desk-two-council");
    expect(await db.select().from(postTags)).toContainEqual({ postId: storyId, tagId: tag?.tagId });

    await stopSandbox(t.deps, owner);
    expect(await db.query.categoryTranslations.findMany()).toEqual([]);
    expect(await db.select().from(tagTranslations)).toEqual([]);
  });

  it("fail the start when they are wrong or not there", () => {
    const bad = category(1, "ok", { icon: "nothing" as never });
    expect(make((c) => c.samples.categories([]))).toThrow(/1 to 12/);
    expect(make((c) => c.samples.categories([bad]))).toThrow(/no icon/);
    expect(make((c) => c.samples.categories([category(1, "a"), category(2, "a")]))).toThrow(/used twice/);
    expect(make((c) => c.samples.categories([category(1, "a"), category(1, "b")]))).toThrow(/used twice/);
    expect(make((c) => c.samples.categories([category(1, "Not a slug")]))).toThrow(/bad slug/);
    expect(make((c) => c.samples.tags([{ key: "Bad Key", t: term("a") }]))).toThrow(/bad or repeated key/);
    expect(make((c) => c.samples.posts([post("a", { category: sampleCategoryRef(3) })]))).toThrow(
      /no sample/,
    );
    expect(make((c) => c.samples.posts([post("a", { tags: ["nobody"] })]))).toThrow(/no sample tag nobody/);
  });

  it("take no address of a sample site or of another plugin", () => {
    const sites = {
      ...testSites,
      personal: { ...testSites.personal, categories: [{ key: "walks", t: term("walks") }] },
    };
    const clash = createPluginRegistry([
      withSetup("deskx", (c) => c.samples.categories([category(1, "walks")])),
    ]);
    expect(() => checkSampleSlugs(clash, sites)).toThrow(/used by another sample/);
    const two = createPluginRegistry(
      ["deskx", "desky"].map((id) => withSetup(id, (c) => c.samples.categories([category(1, "shared")]))),
    );
    expect(() => checkSampleSlugs(two, testSites)).toThrow(/used by another sample/);
  });
});
