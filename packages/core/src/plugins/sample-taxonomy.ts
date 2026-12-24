import {
  CATEGORY_COLORS,
  CATEGORY_ICONS,
  type Locale,
  LocaleSchema,
  requiredText,
  SlugSchema,
} from "@pagewell/schemas";
import type { SampleSites } from "../modules/sandbox/sample.js";
import { fail } from "./context.js";
import type { PluginSampleCategory, PluginSampleTag } from "./contract.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";

// Core categories and tags a plugin ships for its sample posts (ADR 0099), checked at start like those.

/** The most sample categories, and tags, one plugin ships. */
export const PLUGIN_SAMPLE_TERMS_MAX = 12;

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const NAME = requiredText(60);
const DESCRIPTION = requiredText(300);

type Terms = readonly { t: Record<Locale, { name: string; slug: string; description?: string }> }[];

/** A name and a slug, and a description that fits when there is one. */
function checkTerm({ id }: InstalledPlugin, where: string, term: Terms[number]["t"][Locale]): void {
  if (!NAME.safeParse(term?.name).success) fail(id, `${where}: a bad or missing name`);
  if (!SlugSchema.safeParse(term.slug).success) fail(id, `${where}: a bad slug`);
  if (term.description !== undefined && !DESCRIPTION.safeParse(term.description).success)
    fail(id, `${where}: a bad description`);
}

/** Size, and the words in every locale; a slug is unique in its locale, as in the database. */
function checkTerms(plugin: InstalledPlugin, what: string, list: Terms): void {
  if (list.length === 0 || list.length > PLUGIN_SAMPLE_TERMS_MAX)
    fail(plugin.id, `sample ${what}: 1 to ${PLUGIN_SAMPLE_TERMS_MAX}`);
  for (const locale of LocaleSchema.options) {
    const where = `sample ${what} (${locale})`;
    for (const { t } of list) checkTerm(plugin, where, t[locale]);
    const slugs = list.map(({ t }) => t[locale].slug);
    const twice = slugs.find((slug, i) => slugs.indexOf(slug) !== i);
    if (twice) fail(plugin.id, `${where}: the slug ${twice} is used twice`);
  }
}

/** `samples.categories`: the refs are checked with the posts and pages that use them. */
export function addSampleCategories(plugin: InstalledPlugin, list: readonly PluginSampleCategory[]): void {
  checkTerms(plugin, "categories", list);
  for (const { icon, color } of list) {
    if (icon !== undefined && !CATEGORY_ICONS.includes(icon))
      fail(plugin.id, `sample categories: no icon ${icon}`);
    if (color !== undefined && !CATEGORY_COLORS.includes(color))
      fail(plugin.id, `sample categories: no color ${color}`);
  }
  plugin.sampleCategories.push(...list);
}

/** `samples.tags` */
export function addSampleTags(plugin: InstalledPlugin, list: readonly PluginSampleTag[]): void {
  checkTerms(plugin, "tags", list);
  const keys = new Set(list.map(({ key }) => key));
  if (keys.size < list.length || ![...keys].every((key) => KEY.test(key)))
    fail(plugin.id, "sample tags: a bad or repeated key");
  plugin.sampleTags.push(...list);
}

/** At start: every tag of a sample post is one of the plugin's sample tags. */
export function checkSampleTags(plugin: InstalledPlugin): void {
  const keys = new Set(plugin.sampleTags.map(({ key }) => key));
  for (const post of plugin.samplePosts)
    for (const key of post.tags ?? [])
      if (!keys.has(key)) fail(plugin.id, `sample post ${post.key}: no sample tag ${key}`);
}

const slugsIn = (list: Terms) =>
  list.flatMap(({ t }) => Object.entries(t).map(([locale, { slug }]) => `${locale}/${slug}`));

/** At start: the samples of all plugins load with one sample site, so none may take another's address. */
export function checkSampleTermSlugs(registry: PluginRegistry, sites: SampleSites): void {
  const kinds = [
    ["category", Object.values(sites).flatMap((s) => slugsIn(s.categories)), "sampleCategories"],
    ["tag", Object.values(sites).flatMap((s) => slugsIn(s.tags ?? [])), "sampleTags"],
  ] as const;
  for (const [what, ofSites, list] of kinds) {
    const used = new Set(ofSites);
    for (const plugin of registry) {
      for (const slug of slugsIn(plugin[list])) {
        if (used.has(slug)) fail(plugin.id, `the sample ${what} ${slug} is used by another sample`);
        used.add(slug);
      }
    }
  }
}
