import type { Locale } from "@pagewell/schemas";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { media, mediaTranslations, pageTranslations, posts, userRoles, users } from "../db/schema/index.js";
import { registerContentGuard } from "../modules/content-guard.js";
import { itemReader } from "../modules/items/items.public.js";
import { SAMPLES } from "../modules/sandbox/samples/index.js";
import { assertNoSandbox } from "../modules/sandbox/sandbox.guard.js";
import { startSandbox, stopSandbox } from "../modules/sandbox/sandbox.service.js";
import { sampleFiles } from "../modules/sandbox/sandbox.test-utils.js";
import type { Assets } from "../ports/assets.js";
import { createTestDeps } from "../testing/index.js";
import type { ContentType, PluginContext, PluginDefinition, PluginSamplePhoto } from "./contract.js";
import { owner, tiny, USER } from "./plugins.test-utils.js";
import { createPluginRegistry } from "./registry.js";
import { sampleItemRef, samplePhotoRef } from "./sample-refs.js";
import { pluginSamples } from "./samples.js";

type Work = { mediaId: string };

const each = <T>(make: (locale: Locale) => T): Record<Locale, T> => ({
  en: make("en"),
  fa: make("fa"),
  de: make("de"),
});
const photo = (n: number, file: string): PluginSamplePhoto => ({
  ref: samplePhotoRef(n),
  file,
  width: 1600,
  height: 1200,
  alt: each((l) => `${file} ${l}`),
});
const plugin = (id: string, setup: (ctx: PluginContext) => void): PluginDefinition => ({
  ...tiny(id),
  setup,
});
const works = (ctx: PluginContext, id: string) =>
  ctx.contentTypes.register<Work>({
    name: "work",
    label: "Works",
    fields: { safeParse: (v: unknown) => ({ success: true as const, data: v as Work }) },
    edit: `${id}:edit_draft`,
    publish: `${id}:publish`,
  });
const work = (mediaId: string) => each(() => ({ slug: "bowl", data: { mediaId } }));

/** A work, a page block and a post that all show the plugin's first photo. */
const withPhotos = (id: string) =>
  plugin(id, (ctx) => {
    ctx.samples.photos([photo(1, "bowl")]);
    ctx.samples.add(works(ctx, id), [work(samplePhotoRef(1))]);
    ctx.samples.pages([
      {
        key: "show",
        t: each((l) => ({
          title: `Show ${l}`,
          slug: `${id}-show`,
          blocks: [{ type: "photo-quote", data: { mediaId: samplePhotoRef(1), quote: "Clay" } }],
        })),
      },
    ]);
    const body = { type: "doc" as const, content: [{ type: "paragraph" as const }] };
    ctx.samples.posts([
      {
        key: "news",
        daysAgo: 0,
        cover: samplePhotoRef(1),
        t: each((l) => ({ title: `News ${l}`, slug: `${id}-news`, summary: "News", body })),
      },
    ]);
  });

const registry = createPluginRegistry([withPhotos("photoone"), withPhotos("phototwo")]);
const typeOf = (id: string) =>
  registry.flatMap((p) => p.contentTypes).find((t) => t.id === `${id}:work`) as ContentType;

/** The files of core's photos, and of the named plugins' photos in their own folders. */
const filesOf = (ids: readonly string[]): Assets => ({
  read: (path) =>
    sampleFiles.read(
      ids.some((id) => path.startsWith(`samples/${id}/bowl`))
        ? `samples/${SAMPLES.personal.photos[0]?.file}.webp`
        : path,
    ),
});

async function loaded(files: Assets) {
  const t = await createTestDeps();
  await t.deps.db
    .insert(users)
    .values({ id: USER, username: "owner", displayName: "Owner", createdAt: t.clock.now() });
  await t.deps.db.insert(userRoles).values({ userId: USER, roleId: "owner" });
  const on = pluginSamples(registry, { photoone: "on", phototwo: "on" });
  await startSandbox(t.deps, owner, "personal", files, on);
  const [item] = await itemReader(t.deps.db).items(typeOf("photoone"), "en");
  return { t, shown: (item?.data as Work | undefined)?.mediaId };
}
beforeAll(() => registerContentGuard(assertNoSandbox));
afterAll(() => registerContentGuard(null));

describe("plugin sample photos", () => {
  it("load as media that the item, the page block and the post cover show, and leave with the sample", async () => {
    const { t, shown } = await loaded(filesOf(["photoone", "phototwo"]));
    const db = t.deps.db;
    const rows = (await db.select().from(media)).filter((m) => m.filename === "bowl.webp");
    expect(rows).toHaveLength(2); // one per plugin, though both use the number 1
    expect(rows.map((m) => m.id)).toContain(shown);
    const alts = (await db.select().from(mediaTranslations)).filter((a) => a.mediaId === shown);
    expect(alts.map((a) => a.alt)).toEqual(["bowl en"]);
    const page = (await db.select().from(pageTranslations)).find((p) => p.slug === "photoone-show");
    expect(page?.blocks[0]?.data).toMatchObject({ mediaId: shown });
    expect((await db.select().from(posts)).filter((p) => p.coverMediaId === shown)).toHaveLength(1);
    await stopSandbox(t.deps, owner);
    expect(await db.select().from(media)).toEqual([]);
    expect(t.storage.files.size).toBe(0);
  });

  it("are left out when the site ships no files for them, and the sample still loads", async () => {
    const { t, shown } = await loaded(filesOf(["phototwo"]));
    expect(shown).toBeDefined();
    const ids = (await t.deps.db.select({ id: media.id }).from(media)).map((m) => m.id);
    expect(ids).not.toContain(shown);
  });
});

describe("a bad sample photo fails the start", () => {
  let n = 0;
  const make = (add: (ctx: PluginContext, id: string) => void) => () => {
    const id = `badphoto${++n}`;
    return createPluginRegistry([plugin(id, (ctx) => add(ctx, id))]);
  };

  it("by its file name, size, alt text or number", () => {
    expect(make((ctx) => ctx.samples.photos([photo(1, "../bowl")]))).toThrow(/bad or repeated file/);
    expect(make((ctx) => ctx.samples.photos([photo(1, "a"), photo(2, "a")]))).toThrow(/bad or repeated file/);
    expect(make((ctx) => ctx.samples.photos([{ ...photo(1, "a"), width: 0 }]))).toThrow(/a bad size/);
    const noAlt = { ...photo(1, "a"), alt: { ...photo(1, "a").alt, de: "" } };
    expect(make((ctx) => ctx.samples.photos([noAlt]))).toThrow(/missing de alt text/);
    expect(make((ctx) => ctx.samples.photos([]))).toThrow(/1 to 12/);
  });

  it("by its ref: unknown, used twice, or an item's", () => {
    expect(make((ctx, id) => ctx.samples.add(works(ctx, id), [work(samplePhotoRef(3))]))).toThrow(
      /no sample photo has the ref/,
    );
    expect(make((ctx) => ctx.samples.photos([photo(1, "a"), photo(1, "b")]))).toThrow(/used twice/);
    const itemRef = { ...photo(1, "a"), ref: sampleItemRef(1) };
    expect(make((ctx) => ctx.samples.photos([itemRef]))).toThrow(/with samplePhotoRef/);
  });
});
