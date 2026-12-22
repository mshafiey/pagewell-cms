import { IdSchema, type Locale } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pageTranslations, userRoles, users } from "../db/schema/index.js";
import { registerContentGuard } from "../modules/content-guard.js";
import { itemReader } from "../modules/items/items.public.js";
import { assertNoSandbox } from "../modules/sandbox/sandbox.guard.js";
import { startSandbox } from "../modules/sandbox/sandbox.service.js";
import { sampleFiles } from "../modules/sandbox/sandbox.test-utils.js";
import { searchContent } from "../modules/search/search.service.js";
import { updateSettings } from "../modules/settings/settings.service.js";
import { createTestDeps } from "../testing/index.js";
import type { ContentType, PluginContext, PluginDefinition, PluginSampleItem } from "./contract.js";
import { owner, tiny, USER } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { sampleItemRef } from "./sample-refs.js";
import { pluginSamples } from "./samples.js";

// Two types: a maker is one item for every language, a work is one item per language.
type Maker = { name: string; bestWork?: string };
type Work = { title: string; makerId: string };

/** Accepts data whose `key`, when there, is a valid id: a placeholder must pass a real schema. */
const withId = <T>(key: string) => ({
  safeParse: (v: unknown) => {
    const id = (v as Record<string, unknown>)[key];
    return id === undefined || IdSchema.safeParse(id).success
      ? { success: true as const, data: v as T }
      : { success: false as const, error: { issues: [{ path: [key], message: "Invalid id" }] } };
  },
});

const each = <T>(make: (locale: Locale) => T): Record<Locale, T> => ({
  en: make("en"),
  fa: make("fa"),
  de: make("de"),
});
const maker = (slug: string, n: number, bestWork?: string): PluginSampleItem<Maker> => ({
  ref: sampleItemRef(n),
  ...each(() => ({ slug, data: { name: `Maker ${slug}`, ...(bestWork && { bestWork }) } })),
});
const work = (slug: string, n: number, makerRef: string): PluginSampleItem<Work> => ({
  ref: sampleItemRef(n),
  ...each((l) => ({ slug, data: { title: `Work ${slug} ${l}`, makerId: makerRef } })),
});

function types(ctx: PluginContext, id: string) {
  const rights = { edit: `${id}:edit_draft`, publish: `${id}:publish` } as const;
  const makers = ctx.contentTypes.register<Maker>({
    name: "maker",
    label: "Makers",
    fields: withId<Maker>("bestWork"),
    ...rights,
    page: {
      base: `${id}-makers`,
      itemLocale: "main",
      template: "<h1>{{title}}</h1>",
      view: ({ item }) => ({ title: item.data.name, data: {} }),
      search: (data) => ({ title: data.name, text: "" }),
    },
  });
  const works = ctx.contentTypes.register<Work>({
    name: "work",
    label: "Works",
    fields: withId<Work>("makerId"),
    ...rights,
  });
  return { makers, works };
}

const plugin = (id: string, setup: (ctx: PluginContext, id: string) => void): PluginDefinition => ({
  ...tiny(id),
  setup: (ctx) => setup(ctx, id),
});

/** A maker and its work that name each other, and a page whose block names the work. */
const linked = (id: string) =>
  plugin(id, (ctx) => {
    const { makers, works } = types(ctx, id);
    ctx.blocks.add({
      name: "pick",
      label: "Pick",
      description: "One work.",
      fields: withId<{ workId: string }>("workId"),
      template: "<p>{{workId}}</p>",
      sample: { workId: "01JC0000000000000000000001" },
    });
    ctx.samples.add(makers, [maker("ada", 1, sampleItemRef(2))]);
    ctx.samples.add(works, [work("bowl", 2, sampleItemRef(1))]);
    ctx.samples.pages([
      {
        key: "pick",
        t: each((l) => ({
          title: `Pick ${l}`,
          slug: `${id}-pick`,
          blocks: [{ type: `${id}-pick`, data: { workId: sampleItemRef(2) } }],
        })),
      },
    ]);
  });

const registry = createPluginRegistry([linked("linkone"), linked("linktwo")]);
const typeOf = (id: string) =>
  registry.flatMap((p) => p.contentTypes).find((t) => t.id === id) as ContentType;

async function loaded() {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "owner", displayName: "Owner", createdAt: t.clock.now() });
  await t.deps.db.insert(userRoles).values({ userId: USER, roleId: "owner" });
  await updateSettings(t.deps, owner, { locales: ["en", "fa"], defaultLocale: "en" });
  const on = pluginSamples(registry, { linkone: "on", linktwo: "on" });
  await startSandbox(t.deps, owner, "personal", sampleFiles, on);
  const read = itemReader(t.deps.db);
  /** The only item of a type in one language. */
  const the = async <T>(type: string, locale: Locale) => {
    const [item, ...more] = await read.items(typeOf(type), locale);
    if (!item || more.length > 0) throw new Error(`Expected one ${type} in ${locale}`);
    return { id: item.id, data: item.data as T };
  };
  return { t, read, the };
}
beforeAll(() => registerContentGuard(assertNoSandbox));
afterAll(() => registerContentGuard(null));

describe("sample items that point at each other", () => {
  it("get each other's real ids, in both directions and in every language", async () => {
    const { the } = await loaded();
    const ada = await the<Maker>("linkone:maker", "en");
    const bowlEn = await the<Work>("linkone:work", "en");
    const bowlFa = await the<Work>("linkone:work", "fa");
    expect(bowlEn.data.makerId).toBe(ada.id);
    expect(bowlFa.data.makerId).toBe(ada.id);
    expect(ada.data.bestWork).toBe(bowlEn.id);
    expect(bowlFa.id).not.toBe(bowlEn.id);
  });

  it("stay apart when two plugins use the same numbers", async () => {
    const { the } = await loaded();
    const one = await the<Maker>("linkone:maker", "en");
    const two = await the<Maker>("linktwo:maker", "en");
    expect((await the<Work>("linktwo:work", "en")).data.makerId).toBe(two.id);
    expect(two.id).not.toBe(one.id);
  });

  it("are named by a sample page's block with the id of the page's own language", async () => {
    const { t, the } = await loaded();
    const pages = await t.deps.db.select().from(pageTranslations);
    for (const locale of ["en", "fa"] as const) {
      const page = pages.find((p) => p.slug === "linkone-pick" && p.locale === locale);
      const bowl = await the<Work>("linkone:work", locale);
      expect(page?.blocks[0]?.data).toEqual({ workId: bowl.id });
    }
  });

  it("an item of every language is one item, found once in each language's search", async () => {
    const { t, read, the } = await loaded();
    await the<Maker>("linkone:maker", "en");
    expect(await read.items(typeOf("linkone:maker"), "fa")).toEqual([]);
    for (const locale of ["en", "fa"] as const) {
      const { items } = await searchContent(t.deps, { q: "ada", locale, itemTypes: ["linkone:maker"] });
      expect(items).toHaveLength(1);
    }
  });
});

describe("a bad sample ref fails the start", () => {
  let n = 0;
  const make = (add: (t: ReturnType<typeof types>, ctx: PluginContext) => void) => () =>
    createPluginRegistry([plugin(`badref${++n}`, (ctx, id) => add(types(ctx, id), ctx))]);

  it("when no sample item has it", () => {
    expect(make((t, ctx) => ctx.samples.add(t.works, [work("a", 1, sampleItemRef(7))]))).toThrow(
      /no sample item has the ref/,
    );
  });

  it("when two items share it", () => {
    expect(make((t, ctx) => ctx.samples.add(t.makers, [maker("a", 1), maker("b", 1)]))).toThrow(/used twice/);
  });

  it("when it is not made with sampleItemRef", () => {
    const own = { ...maker("a", 1), ref: "ada" };
    expect(make((t, ctx) => ctx.samples.add(t.makers, [own]))).toThrow(/make the ref ada with sampleItemRef/);
    expect(() => sampleItemRef(0)).toThrow(/1 to 9999/);
  });
});
