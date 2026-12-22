import type { Locale } from "@pagewell/schemas";
import { beforeEach, describe, expect, it } from "vitest";
import { items } from "../../db/schema/index.js";
import type { ContentType, PluginItemPage } from "../../plugins/contract.js";
import { definePlugin } from "../../plugins/contract.js";
import { createPluginRegistry } from "../../plugins/registry.js";
import { NO_PLUGIN_SAMPLES } from "../../plugins/samples.js";
import type { TestDeps } from "../../testing/index.js";
import { as, contentTestDeps, USER } from "../content.test-utils.js";
import { startSandbox } from "../sandbox/sandbox.service.js";
import { testSamples } from "../sandbox/sandbox.test-utils.js";
import { updateSettings } from "../settings/settings.service.js";
import { REBUILD_PER_RUN, rebuildSearchIndex } from "./search.rebuild.js";
import { searchContent } from "./search.service.js";

// The search rebuild covers the live items of plugin content types (ADR 0042): published copy only.

type Shell = { title: string };
const fields = {
  safeParse: (v: unknown) =>
    typeof (v as Partial<Shell>)?.title === "string"
      ? { success: true as const, data: v as Shell }
      : { success: false as const, error: { issues: [{ path: ["title"], message: "Required" }] } },
};
const page: PluginItemPage<Shell> = {
  base: "shells",
  view: async ({ item }) => ({ title: item.data.title, data: {} }),
  template: "<h1>{{item.title}}</h1>",
  search: (data) => ({ title: data.title, text: `A shell called ${data.title}` }),
};

let type: ContentType | undefined;
createPluginRegistry([
  definePlugin({
    ...{ id: "beach", version: "1.0.0", requires: "^0.1.0", plan: "free" },
    about: { name: "Beach", what: "Shells.", adds: "a shell list.", icon: "grid" },
    permissions: [
      { permission: "beach:edit", roles: ["owner"] },
      { permission: "beach:publish", roles: ["owner"] },
    ],
    setup(ctx) {
      type = ctx.contentTypes.register({
        ...{ name: "shell", label: "Shells", fields, edit: "beach:edit", publish: "beach:publish" },
        page,
      });
    },
  }),
]);
const searchable = type as ContentType;
/** The same type in an older plugin build, before its page had a `search` function. */
const unsearchable = { ...searchable, page: { ...page, search: undefined } } as ContentType;

let t: TestDeps;
let n = 0;
async function addRow(published: Shell | null, draft: Shell, locale: Locale = "en") {
  const now = t.clock.now();
  const id = `01J9${String(n++).padStart(22, "0")}`;
  const stamp = { createdBy: USER, createdAt: now, updatedBy: USER, updatedAt: now };
  await t.deps.db.insert(items).values({
    ...{ id, type: searchable.id, locale, slug: `s-${n}`, draft, published, publishedAt: published && now },
    ...stamp,
  });
}
const found = async (q: string) =>
  (await searchContent(t.deps, { q, itemTypes: [searchable.id], limit: 50 })).items.map((i) => i.slug);

/** Runs the job a few times (posts and pages first: none here); returns the counts of runs that did work. */
async function runAll(types: readonly ContentType[]): Promise<number[]> {
  const counts: number[] = [];
  for (let i = 0; i < 6; i++) counts.push(await rebuildSearchIndex(t.deps, types));
  return counts.filter((c) => c > 0);
}

beforeEach(async () => {
  t = await contentTestDeps();
});

describe("search rebuild: plugin items", () => {
  it("indexes every live item over several runs, the published copy only, then does no work", async () => {
    for (let i = 0; i < REBUILD_PER_RUN; i++) await addRow({ title: `Cone ${i}` }, { title: `Cone ${i}` });
    await addRow({ title: "Pearl" }, { title: "Unsaved idea" });
    await addRow(null, { title: "Secret draft" });
    expect(await found("pearl")).toEqual([]);
    expect(await runAll([searchable])).toEqual([REBUILD_PER_RUN, 1]);
    expect(await found("pearl")).toHaveLength(1);
    expect(await found("cone")).toHaveLength(REBUILD_PER_RUN);
    expect(await found("unsaved")).toEqual([]);
    expect(await found("secret")).toEqual([]);
    t.queries.length = 0;
    expect(await rebuildSearchIndex(t.deps, [searchable])).toBe(0);
    expect(t.queries).toHaveLength(1);
  });

  it("starts again when a type gains a search function", async () => {
    await addRow({ title: "Conch" }, { title: "Conch" });
    expect(await runAll([unsearchable])).toEqual([]);
    expect(await found("conch")).toEqual([]);
    expect(await runAll([searchable])).toEqual([1]);
    expect(await found("conch")).toHaveLength(1);
  });
});

describe("sandbox: sample items", () => {
  it("are found by site search as soon as the sample loads", async () => {
    await updateSettings(t.deps, as("owner"), { plugins: { beach: "on" } });
    const sample = { slug: "whelk", data: { title: "Whelk" } };
    const set = { type: searchable, items: [{ en: sample, fa: sample, de: sample }] };
    await startSandbox(t.deps, as("owner"), "company", testSamples, { ...NO_PLUGIN_SAMPLES, items: [set] });
    expect(await found("whelk")).toEqual(["whelk"]);
  });
});
