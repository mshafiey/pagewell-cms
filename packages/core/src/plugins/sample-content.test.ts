import type { Locale, RichTextDoc } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { userRoles, users } from "../db/schema/index.js";
import { registerContentGuard } from "../modules/content-guard.js";
import { findLiveHomePage, findLivePost } from "../modules/live/live.items.js";
import { findSiteMenus } from "../modules/live/live.site.js";
import { assertNoSandbox } from "../modules/sandbox/sandbox.guard.js";
import { startSandbox } from "../modules/sandbox/sandbox.service.js";
import { testSamples, testSites } from "../modules/sandbox/sandbox.test-utils.js";
import { createTestDeps } from "../testing/index.js";
import type { PluginContext, PluginSamplePage, PluginSamplePost } from "./contract.js";
import { owner, USER, withSetup } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { checkSampleSlugs } from "./sample-content.js";
import { pluginSamples } from "./samples.js";

// Core pages and posts a plugin ships for the sandbox (ADR 0054).

const LOCALES: Locale[] = ["en", "fa", "de"];
const per = <T>(make: (locale: Locale) => T) =>
  Object.fromEntries(LOCALES.map((l) => [l, make(l)])) as Record<Locale, T>;
const doc = (text: string): RichTextDoc => ({
  type: "doc",
  content: [{ type: "paragraph", content: [{ type: "text", text }] }],
});
const titled = {
  safeParse: (v: unknown) =>
    typeof (v as { title?: unknown } | null)?.title === "string"
      ? { success: true as const, data: v as { title: string } }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};
const ticker = {
  ...{ name: "ticker", label: "Ticker", description: "One line of news.", fields: titled },
  ...{ sample: { title: "Now" }, template: `<p class="ticker">{{title}}</p>`, css: "" },
};

const page = (key: string, slug: string, extra: Partial<PluginSamplePage> = {}): PluginSamplePage => ({
  key,
  t: per((l) => ({
    title: `Front ${l}`,
    slug,
    blocks: [
      { type: "hero", data: { heading: `Today ${l}` } },
      { type: "deskx-ticker", data: { title: `Ticker ${l}` } },
    ],
  })),
  ...extra,
});
const post = (key: string, slug: string): PluginSamplePost => ({
  key,
  daysAgo: 1,
  t: per((l) => ({ title: `Story ${l}`, slug, summary: "A short story.", body: doc(`Body ${l}`) })),
});

const registry = createPluginRegistry([
  withSetup("deskx", (ctx: PluginContext) => {
    ctx.blocks.add(ticker);
    ctx.samples.pages([page("front", "front-desk", { home: true, menu: per(() => "Desk") })]);
    ctx.samples.posts([post("story", "first-story")]);
  }),
]);

async function emptySite() {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "owner", displayName: "Owner", createdAt: t.clock.now() });
  await t.deps.db.insert(userRoles).values({ userId: USER, roleId: "owner" });
  return t;
}
beforeAll(() => registerContentGuard(assertNoSandbox));
afterAll(() => registerContentGuard(null));

describe("plugin sample pages and posts", () => {
  it("load with the sample: the plugin page is the home with its block, linked in the menu", async () => {
    const t = await emptySite();
    await startSandbox(t.deps, owner, "personal", testSamples, pluginSamples(registry, { deskx: "on" }));
    const homes = await findLiveHomePage(t.deps);
    expect(homes).toHaveLength(1);
    expect(homes[0]?.title).toBe("Front en");
    expect(homes[0]?.blocks.map((b) => b.type)).toEqual(["hero", "deskx-ticker"]);
    expect((await findSiteMenus(t.deps, "en")).main.at(-1)?.label).toBe("Desk");
    expect((await findLivePost(t.deps, "en", "first-story"))?.title).toBe("Story en");
  });

  it("stay out while the plugin is off", async () => {
    const t = await emptySite();
    await startSandbox(t.deps, owner, "personal", testSamples, pluginSamples(registry, {}));
    expect(await findLivePost(t.deps, "en", "first-story")).toBeUndefined();
    expect((await findLiveHomePage(t.deps))[0]?.title).not.toBe("Front en");
  });

  it("refuse at start a missing locale, two homes, a bad block and a shared slug", () => {
    let n = 0;
    const make = (add: (ctx: PluginContext) => void) => () =>
      createPluginRegistry([withSetup(`bad${++n}y`, (ctx) => add(ctx))]);
    const { de: _, ...noDe } = page("a", "a-page").t;
    const missing = { key: "a", t: noDe } as PluginSamplePage;
    expect(make((ctx) => ctx.samples.pages([missing]))).toThrow(/\(de\): a bad or missing title/);
    const twoHomes = [page("a", "a-page", { home: true }), page("b", "b-page", { home: true })];
    expect(make((ctx) => ctx.samples.pages(twoHomes))).toThrow(/one home page/);
    const badBlock = {
      key: "a",
      t: per(() => ({ title: "A", slug: "a-page", blocks: [{ type: "nope", data: {} }] })),
    };
    expect(make((ctx) => ctx.samples.pages([badBlock]))).toThrow(/sample page a/);
    const shared = (id: string) => withSetup(id, (ctx) => ctx.samples.posts([post("a", "shared-story")]));
    expect(() => createPluginRegistry([shared("sharex1"), shared("sharex2")])).toThrow(
      /another plugin's sample/,
    );
    expect(make((ctx) => ctx.samples.posts([{ ...post("a", "x-post"), daysAgo: -1 }]))).toThrow(/daysAgo/);
  });

  it("refuse at start a slug that a sample site uses, in any template", () => {
    expect(() => checkSampleSlugs(registry, testSites)).not.toThrow();
    for (const [n, slug] of ["home", "first-guide", "lake-walk"].entries()) {
      const taken = createPluginRegistry([
        withSetup(`takenx${n}`, (ctx) => ctx.samples.posts([post("a", slug)])),
      ]);
      expect(() => checkSampleSlugs(taken, testSites)).toThrow(`${slug} is used by another sample`);
    }
  });
});
