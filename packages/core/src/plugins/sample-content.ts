import {
  type BlockEnvelope,
  LocaleSchema,
  RichTextDocSchema,
  requiredText,
  SlugSchema,
} from "@pagewell/schemas";
import { parseBlocks } from "../blocks/registry.js";
import type { SampleSites } from "../modules/sandbox/sample.js";
import { fail } from "./context.js";
import type { PluginSamplePage, PluginSamplePost } from "./contract.js";
import type { InstalledPlugin, PluginRegistry } from "./installed.js";
import { checkSampleRefs } from "./sample-refs.js";
import { checkSampleTags, checkSampleTermSlugs } from "./sample-taxonomy.js";

// Core pages and posts a plugin ships for the sandbox (ADR 0054): checked at start, so a broken
// sample fails a test of the plugin, never a site that loads it.

/** The most sample pages, and posts, one plugin ships. */
export const PLUGIN_SAMPLE_CONTENT_MAX = 20;

const KEY = /^[a-z][a-z0-9-]{0,39}$/;
const TITLE = requiredText(200);
const SUMMARY = requiredText(500);

type Entry = { key: string; t: Record<string, { title: string; slug: string }> };
const slugsOf = (e: Entry) => Object.values(e.t).map((t) => t.slug);

/**
 * Size, keys, titles and slugs in every locale, unique among the plugin's sample pages and posts
 * (`earlier`). Fails the start.
 */
function checkEntries(plugin: InstalledPlugin, what: string, list: readonly Entry[]) {
  if (list.length === 0 || list.length > PLUGIN_SAMPLE_CONTENT_MAX)
    fail(plugin.id, `sample ${what}: 1 to ${PLUGIN_SAMPLE_CONTENT_MAX}`);
  const earlier = [...plugin.samplePages, ...plugin.samplePosts];
  const keys = new Set(earlier.map((e) => e.key));
  const slugs = new Set(earlier.flatMap(slugsOf));
  for (const entry of list) {
    if (!KEY.test(entry.key) || keys.has(entry.key))
      fail(plugin.id, `sample ${what}: bad or repeated key ${entry.key}`);
    keys.add(entry.key);
    for (const locale of LocaleSchema.options) {
      const one = entry.t[locale];
      const where = `sample ${what} ${entry.key} (${locale})`;
      if (!one || !TITLE.safeParse(one.title).success) fail(plugin.id, `${where}: a bad or missing title`);
      if (!SlugSchema.safeParse(one.slug).success) fail(plugin.id, `${where}: a bad slug`);
      if (slugs.has(one.slug)) fail(plugin.id, `${where}: the slug ${one.slug} is used by another sample`);
    }
    for (const slug of new Set(slugsOf(entry))) slugs.add(slug);
  }
}

/** `samples.pages`: at most one home page; blocks are checked once the plugin's blocks are known. */
export function addSamplePages(plugin: InstalledPlugin, list: readonly PluginSamplePage[]) {
  checkEntries(plugin, "pages", list);
  if (list.filter((p) => p.home).length > 1) fail(plugin.id, "sample pages: one home page at most");
  plugin.samplePages.push(...list);
}

/** `samples.posts`: a summary and a rich-text body in every locale. */
export function addSamplePosts(plugin: InstalledPlugin, list: readonly PluginSamplePost[]) {
  checkEntries(plugin, "posts", list);
  for (const post of list) {
    if (!Number.isInteger(post.daysAgo) || post.daysAgo < 0 || post.daysAgo > 365)
      fail(plugin.id, `sample post ${post.key}: daysAgo is 0 to 365`);
    for (const t of Object.values(post.t)) {
      if (!SUMMARY.safeParse(t.summary).success || !RichTextDocSchema.safeParse(t.body).success)
        fail(plugin.id, `sample post ${post.key}: a bad summary or body`);
    }
  }
  plugin.samplePosts.push(...list);
}

const placeholderId = (n: number) => `0000000000BK${String(n).padStart(14, "0")}`;

/**
 * At start, after the plugin's blocks are registered: each sample page's blocks pass the block checks
 * (core blocks and the blocks of this or an earlier plugin), every sample ref has its item or photo, and no
 * two plugins share a sample slug.
 */
export function checkSampleContent(registry: PluginRegistry): void {
  const plugin = registry.at(-1);
  if (!plugin) return;
  checkSampleRefs(plugin);
  checkSampleTags(plugin);
  for (const page of plugin.samplePages) {
    for (const [locale, t] of Object.entries(page.t)) {
      const blocks = t.blocks.map((b, n) => ({ ...b, id: placeholderId(n) }) as BlockEnvelope);
      const parsed = parseBlocks(blocks);
      if (!parsed.ok) fail(plugin.id, `sample page ${page.key} (${locale}): ${parsed.issues[0]?.message}`);
    }
  }
  const slugs = new Set(registry.slice(0, -1).flatMap(sampleSlugs));
  const taken = sampleSlugs(plugin).find((slug) => slugs.has(slug));
  if (taken) fail(plugin.id, `the sample slug ${taken} is used by another plugin's sample`);
}

const sampleSlugs = (p: InstalledPlugin) => [...p.samplePages, ...p.samplePosts].flatMap(slugsOf);

/**
 * At start, once the plugins and the sample sites are both known: no plugin's sample page or post takes a
 * slug that a sample site uses, in any template and locale (they load together).
 */
export function checkSampleSlugs(registry: PluginRegistry, sites: SampleSites): void {
  const used = new Set(Object.values(sites).flatMap((s) => [...s.posts, ...s.pages].flatMap(slugsOf)));
  for (const plugin of registry) {
    const taken = sampleSlugs(plugin).find((slug) => used.has(slug));
    if (taken) fail(plugin.id, `the sample slug ${taken} is used by another sample`);
  }
  checkSampleTermSlugs(registry, sites);
}
