import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { userRoles, users } from "../db/schema/index.js";
import { registerContentGuard } from "../modules/content-guard.js";
import { itemReader } from "../modules/items/items.public.js";
import { saveItemDraft } from "../modules/items/items.service.js";
import { assertNoSandbox } from "../modules/sandbox/sandbox.guard.js";
import { startSandbox, stopSandbox } from "../modules/sandbox/sandbox.service.js";
import { sampleFiles } from "../modules/sandbox/sandbox.test-utils.js";
import { createTestDeps } from "../testing/index.js";
import type { ContentType, PluginContext, PluginDefinition, PluginSampleItem } from "./contract.js";
import { editor, owner, tiny, titled, USER } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { NO_PLUGIN_SAMPLES, pluginSamples } from "./samples.js";

type Thing = { title: string };
const item = (slug: string, title: string): PluginSampleItem<Thing> => ({
  en: { slug, data: { title } },
  fa: { slug, data: { title: `${title} (fa)` } },
  de: { slug, data: { title: `${title} (de)` } },
});

const thing = (ctx: PluginContext, id: string): ContentType<Thing> =>
  ctx.contentTypes.register({
    name: "thing",
    label: "Things",
    fields: titled,
    edit: `${id}:edit_draft`,
    publish: `${id}:publish`,
  });
const withSamples = (id: string, list: (ctx: PluginContext, id: string) => void): PluginDefinition => ({
  ...tiny(id),
  setup: (ctx) => list(ctx, id),
});

const registry = createPluginRegistry([
  withSamples("samply", (ctx, id) =>
    ctx.samples.add(thing(ctx, id), [item("one", "One"), item("two", "Two")]),
  ),
]);
const type = registry[0]?.contentTypes[0] as ContentType;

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

describe("plugin samples", () => {
  it("come only from plugins that are on", () => {
    expect(pluginSamples(registry, {})).toEqual(NO_PLUGIN_SAMPLES);
    expect(pluginSamples(registry, { samply: "on" }).items.map((s) => s.items.length)).toEqual([2]);
  });

  it("load published with the sample site and leave with it", async () => {
    const t = await emptySite();
    await startSandbox(t.deps, owner, "personal", sampleFiles, pluginSamples(registry, { samply: "on" }));
    const read = itemReader(t.deps.db);
    expect((await read.items(type, "en")).map((i) => i.data)).toEqual([{ title: "One" }, { title: "Two" }]);
    await expect(
      saveItemDraft(t.deps, editor, type, { locale: "en", slug: "mine", data: { title: "Mine" } }),
    ).rejects.toMatchObject({ code: "conflict" });
    await stopSandbox(t.deps, owner);
    expect(await read.items(type, "en")).toEqual([]);
  });

  it("an item of a plugin means the site is not empty: the sandbox does not start", async () => {
    const t = await emptySite();
    await saveItemDraft(t.deps, editor, type, { locale: "en", slug: "mine", data: { title: "Mine" } });
    await expect(startSandbox(t.deps, owner, "personal", sampleFiles)).rejects.toMatchObject({
      code: "conflict",
    });
  });

  it("refuse at start another plugin's type, a missing locale, a repeated slug and data off the schema", () => {
    let n = 0;
    const make = (add: (ctx: PluginContext, id: string) => void) => () =>
      createPluginRegistry([withSamples(`bad${++n}x`, add)]);
    const foreign = { ...type, id: "other:thing" };
    expect(make((ctx) => ctx.samples.add(foreign, [item("a", "A")]))).toThrow(
      /register the content type first/,
    );
    const { de: _, ...noDe } = item("a", "A");
    expect(make((ctx, id) => ctx.samples.add(thing(ctx, id), [noDe as PluginSampleItem<Thing>]))).toThrow(
      /missing de slug/,
    );
    expect(make((ctx, id) => ctx.samples.add(thing(ctx, id), [item("a", "A"), item("a", "B")]))).toThrow(
      /used twice/,
    );
    const bad = { ...item("a", "A"), en: { slug: "a", data: {} as Thing } };
    expect(make((ctx, id) => ctx.samples.add(thing(ctx, id), [bad]))).toThrow(/does not fit/);
    expect(make((ctx, id) => ctx.samples.add(thing(ctx, id), []))).toThrow(/1 to 30/);
  });
});
