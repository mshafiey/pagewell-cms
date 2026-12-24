import { type Locale, LocaleSchema, type PluginState, SlugSchema } from "@pagewell/schemas";
import type { items } from "../db/schema/index.js";
import { type Collector, fail } from "./context.js";
import type {
  ContentType,
  PluginContext,
  PluginSampleCategory,
  PluginSampleItem,
  PluginSamplePage,
  PluginSamplePhoto,
  PluginSamplePost,
  PluginSampleTag,
} from "./contract.js";
import type { PluginRegistry } from "./installed.js";
import { addSamplePages, addSamplePosts } from "./sample-content.js";
import { addSamplePhotos } from "./sample-photos.js";
import { type SampleItemIds, withPluginRefs, withSampleIds } from "./sample-refs.js";
import { addSampleCategories, addSampleTags } from "./sample-taxonomy.js";
import { isPluginOn } from "./state.js";

/** The most sample items one content type ships: a sample shows the idea, it is not a data set. */
export const PLUGIN_SAMPLE_MAX = 30;

type Data = Record<string, unknown>;

/** One content type's sample items, parsed by its schema, as the sandbox loads them. */
export type PluginSampleSet = { type: ContentType; items: readonly PluginSampleItem<Data>[] };

/**
 * `samples.add`: example items of one of the plugin's content types for the sandbox. Every item has
 * every locale Pagewell supports (the site loads the ones it uses), and each locale's data passes the
 * type's schema at start, so a broken sample fails a test, not a site.
 */
export function samples({ plugin, claim }: Collector): PluginContext["samples"] {
  return {
    add(type, list) {
      const where = `samples of ${type.id}`;
      if (!plugin.contentTypes.includes(type)) fail(plugin.id, `${where}: register the content type first`);
      if (list.length === 0 || list.length > PLUGIN_SAMPLE_MAX)
        fail(plugin.id, `${where}: 1 to ${PLUGIN_SAMPLE_MAX} items`);
      const parsed = list.map(({ ref }) => (ref === undefined ? {} : { ref }) as PluginSampleItem<Data>);
      for (const locale of LocaleSchema.options) {
        const slugs = new Set<string>();
        list.forEach((item, i) => {
          const one = item[locale];
          if (!one || !SlugSchema.safeParse(one.slug).success)
            fail(plugin.id, `${where}: a bad or missing ${locale} slug`);
          if (slugs.has(one.slug)) fail(plugin.id, `${where}: the ${locale} slug ${one.slug} is used twice`);
          slugs.add(one.slug);
          const data = type.fields.safeParse(one.data);
          if (!data.success) fail(plugin.id, `${where}: ${one.slug} does not fit the schema`);
          (parsed[i] as PluginSampleItem<Data>)[locale] = { slug: one.slug, data: data.data as Data };
        });
      }
      claim(where);
      plugin.samples.push({ type, items: parsed });
    },
    photos(list) {
      claim("sample photos");
      addSamplePhotos(plugin, list);
    },
    categories(list) {
      claim("sample categories");
      addSampleCategories(plugin, list);
    },
    tags(list) {
      claim("sample tags");
      addSampleTags(plugin, list);
    },
    pages(list) {
      claim("sample pages");
      addSamplePages(plugin, list);
    },
    posts(list) {
      claim("sample posts");
      addSamplePosts(plugin, list);
    },
  };
}

/** What the plugins that are on add to the sample site; keys are `<plugin id>:<key>`. */
export type PluginSamples = {
  items: PluginSampleSet[];
  pages: PluginSamplePage[];
  posts: PluginSamplePost[];
  /** `file` holds the plugin's folder here: `<plugin id>/<file>`. */
  photos: PluginSamplePhoto[];
  categories: PluginSampleCategory[];
  tags: PluginSampleTag[];
};
export const NO_PLUGIN_SAMPLES: PluginSamples = {
  items: [],
  pages: [],
  posts: [],
  photos: [],
  categories: [],
  tags: [],
};

/** The samples of the plugins that are on, in config order: what the sandbox loads with the site sample. */
export function pluginSamples(registry: PluginRegistry, state: PluginState): PluginSamples {
  const on = registry
    .filter((p) => isPluginOn(state, p.id))
    .map((p, i) => ({
      id: p.id,
      samples: p.samples.map((s) => ({ ...s, items: withPluginRefs(s.items, i) })),
      samplePages: withPluginRefs(p.samplePages, i),
      samplePosts: withPluginRefs(p.samplePosts, i).map((x) => ({
        ...x,
        ...(x.tags && { tags: x.tags.map((key) => `${p.id}:${key}`) }),
      })),
      sampleCategories: withPluginRefs(p.sampleCategories, i),
      sampleTags: p.sampleTags,
      samplePhotos: withPluginRefs(p.samplePhotos, i).map((x) => ({ ...x, file: `${p.id}/${x.file}` })),
    }));
  const keyed = <T extends { key: string }>(p: { id: string }, list: T[]) =>
    list.map((x) => ({ ...x, key: `${p.id}:${x.key}` }));
  return {
    items: on.flatMap((p) => p.samples),
    pages: on.flatMap((p) => keyed(p, p.samplePages)),
    posts: on.flatMap((p) => keyed(p, p.samplePosts)),
    photos: on.flatMap((p) => p.samplePhotos),
    categories: on.flatMap((p) => p.sampleCategories),
    tags: on.flatMap((p) => keyed(p, p.sampleTags)),
  };
}

type ItemRow = typeof items.$inferInsert;

/**
 * Published item rows for the site's locales, by the sandbox owner at the load time, and the ids of the
 * items with a `ref`. An item of every language (`itemLocale: "main"`) is one row, in the main one.
 */
export function sampleItemRows(
  sets: readonly PluginSampleSet[],
  at: {
    locales: readonly Locale[];
    defaultLocale: Locale;
    newId: () => string;
    now: string;
    userId: string;
    /** The media id of each sample photo, by its `ref`. */
    mediaIds: ReadonlyMap<string, string>;
  },
): { rows: ItemRow[]; ids: SampleItemIds } {
  const ids = new Map<string, Partial<Record<Locale, string>>>();
  const stamp = {
    publishedAt: at.now,
    createdBy: at.userId,
    createdAt: at.now,
    updatedBy: at.userId,
    updatedAt: at.now,
  };
  // Lists show the newest first; written last, the first sample item gets the newest id and comes first.
  const made = sets.flatMap(({ type, items: list }) =>
    [...list].reverse().flatMap((item) => {
      const everyLanguage = type.page?.itemLocale === "main";
      const rows = (everyLanguage ? [at.defaultLocale] : at.locales).map((locale) => ({
        id: at.newId(),
        type: type.id,
        locale,
        ...item[locale],
      }));
      if (item.ref)
        ids.set(item.ref, Object.fromEntries(at.locales.map((l, i) => [l, rows[everyLanguage ? 0 : i]?.id])));
      return rows;
    }),
  );
  // Every id is known now, so an item may name one that comes later in the list.
  const rows = made.map(({ data, ...row }) => {
    const live = withSampleIds(data, { itemIds: ids, mediaIds: at.mediaIds }, row.locale);
    return { ...row, draft: live, published: live, ...stamp };
  });
  return { rows, ids };
}
