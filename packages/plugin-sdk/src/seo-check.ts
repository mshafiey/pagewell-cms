// `checkSeo`: the SEO rules every plugin page keeps (ADR 0058), checked in the plugin's own tests. Core
// draws the head (title, description, canonical, languages, JSON-LD), so this checks what only the
// plugin gives: each sample item's view in every language, and its structured data.
import { getSettings } from "@pagewell/core";
import { items } from "@pagewell/core/db";
import { type PluginSampleItem, sampleItemRows } from "@pagewell/core/plugins";
import { type ItemPageEntry, itemPages, itemStructuredData, viewItem } from "@pagewell/core/public";
import { type Locale, LocaleSchema, type PublishedItem, type Settings } from "@pagewell/schemas";
import { type PluginTest, TEST_USER } from "./testing.js";

/** Longest title and description that search results show whole. */
export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;

const EXAMPLE_ORIGIN = "https://example.com";

type Problem = string;

function viewProblems(at: string, view: { title: string; description?: string } | null): Problem[] {
  if (!view) return [`${at}: view gave no page for a published sample`];
  const out: Problem[] = [];
  const title = view.title.trim();
  if (!title || title.length > SEO_TITLE_MAX)
    out.push(`${at}: title must be 1 to ${SEO_TITLE_MAX} characters`);
  const description = view.description?.trim() ?? "";
  if (!description) out.push(`${at}: no description (search results would show a random part of the page)`);
  else if (description.length > SEO_DESCRIPTION_MAX)
    out.push(`${at}: description is over ${SEO_DESCRIPTION_MAX} characters`);
  return out;
}

type Row = ReturnType<typeof sampleItemRows>["rows"][number];

/**
 * Every sample of the plugin as a published item in every language, the way the sandbox loads them, so a
 * view that reads related published items finds them. Gives the stored rows.
 */
async function loadSamples(t: PluginTest, defaultLocale: Locale): Promise<Row[]> {
  const at = {
    locales: LocaleSchema.options,
    defaultLocale,
    newId: () => t.deps.ids.newId(),
    now: t.clock.now(),
    userId: TEST_USER,
    // Ids of no media: the check reads titles, texts and addresses, never a picture.
    mediaIds: new Map(t.plugin.samplePhotos.map((p) => [p.ref, t.deps.ids.newId()])),
  };
  const { rows } = sampleItemRows(t.plugin.samples, at);
  for (let i = 0; i < rows.length; i += 10) await t.deps.db.insert(items).values(rows.slice(i, i + 10));
  return rows;
}

async function checkSample(
  t: PluginTest,
  settings: Settings,
  entry: ItemPageEntry,
  { ref: _, ...sample }: PluginSampleItem,
  rows: Row[],
) {
  const out: Problem[] = [];
  const main = settings.defaultLocale;
  const stored = (locale: string) =>
    rows.find(
      (r) => r.type === entry.type.id && r.locale === locale && r.slug === sample[locale as Locale]?.slug,
    );
  for (const [locale, own] of Object.entries(sample) as [Locale, { slug: string }][]) {
    const row = stored(entry.page.itemLocale === "main" ? main : locale);
    const at = `${entry.page.base}/${own.slug} (${locale})`;
    if (!row) {
      out.push(`${at}: the sample was not loaded`);
      continue;
    }
    const item: PublishedItem = {
      id: row.id as string,
      locale: row.locale as Locale,
      slug: row.slug,
      data: row.published as Record<string, unknown>,
      publishedAt: row.publishedAt as string,
    };
    const shown = await viewItem(t.deps, settings, entry, locale, item);
    out.push(...viewProblems(at, shown?.view ?? null));
    if (!shown || !entry.page.structuredData) continue;
    const url = `${EXAMPLE_ORIGIN}/${locale}/${entry.page.base}/${own.slug}/`;
    const call = { item, locale, view: shown.view, url };
    itemStructuredData(settings, entry, call, () =>
      out.push(`${at}: structured data throws or is not valid`),
    );
  }
  return out;
}

/**
 * Checks every public page type of the plugin against the SEO rules, with its samples in every language.
 * Gives the problems, each naming the page and language; a test expects `[]`. The plugin is turned on and
 * its samples are loaded as published items first (call it once per test plugin).
 */
export async function checkSeo(t: PluginTest): Promise<Problem[]> {
  await t.turnOn();
  const { settings } = await getSettings(t.deps);
  const rows = await loadSamples(t, settings.defaultLocale);
  const problems: Problem[] = [];
  for (const entry of itemPages(t.registry).filter((e) => e.pluginId === t.plugin.id)) {
    const samples = t.plugin.samples.find((s) => s.type.id === entry.type.id)?.items ?? [];
    if (samples.length === 0) problems.push(`${entry.page.base}: no samples to check (samples.add)`);
    for (const sample of samples) problems.push(...(await checkSample(t, settings, entry, sample, rows)));
  }
  return problems;
}
