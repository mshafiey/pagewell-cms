import { type Locale, LocaleSchema, type PluginState, SlugSchema } from "@pagewell/schemas";
import type { items } from "../db/schema/index.js";
import { type Collector, fail } from "./context.js";
import type {
  ContentType,
  PluginContext,
  PluginSampleItem,
  PluginSamplePage,
  PluginSamplePost,
} from "./contract.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";
import { addSamplePages, addSamplePosts } from "./sample-content.js";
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
      const parsed: PluginSampleItem<Data>[] = list.map(() => ({}) as PluginSampleItem<Data>);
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
};
export const NO_PLUGIN_SAMPLES: PluginSamples = { items: [], pages: [], posts: [] };

/** The samples of the plugins that are on, in config order: what the sandbox loads with the site sample. */
export function pluginSamples(registry: PluginRegistry, state: PluginState): PluginSamples {
  const on = registry.filter((p) => isPluginOn(state, p.id));
  const keyed = <T extends { key: string }>(p: InstalledPlugin, list: T[]) =>
    list.map((x) => ({ ...x, key: `${p.id}:${x.key}` }));
  return {
    items: on.flatMap((p) => p.samples),
    pages: on.flatMap((p) => keyed(p, p.samplePages)),
    posts: on.flatMap((p) => keyed(p, p.samplePosts)),
  };
}

type ItemRow = typeof items.$inferInsert;

/** Published item rows for the site's locales, by the sandbox owner at the load time. */
export function sampleItemRows(
  sets: readonly PluginSampleSet[],
  at: { locales: readonly Locale[]; newId: () => string; now: string; userId: string },
): ItemRow[] {
  const stamp = {
    publishedAt: at.now,
    createdBy: at.userId,
    createdAt: at.now,
    updatedBy: at.userId,
    updatedAt: at.now,
  };
  // Lists show the newest first; written last, the first sample item gets the newest id and comes first.
  return sets.flatMap(({ type, items: list }) =>
    [...list].reverse().flatMap((item) =>
      at.locales.map((locale) => {
        const { slug, data } = item[locale];
        return { id: at.newId(), type: type.id, locale, slug, draft: data, published: data, ...stamp };
      }),
    ),
  );
}
