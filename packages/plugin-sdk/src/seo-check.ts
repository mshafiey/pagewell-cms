// `checkSeo`: the SEO rules every plugin page keeps (ADR 0058), checked in the plugin's own tests. Core
// draws the head (title, description, canonical, languages, JSON-LD), so this checks what only the
// plugin gives: each sample item's view in every language, and its structured data.
import { getSettings } from "@pagewell/core";
import { type ItemPageEntry, itemPages, itemStructuredData, viewItem } from "@pagewell/core/public";
import type { Locale, PublishedItem, Settings } from "@pagewell/schemas";
import type { PluginTest } from "./testing.js";

/** Longest title and description that search results show whole. */
export const SEO_TITLE_MAX = 70;
export const SEO_DESCRIPTION_MAX = 160;

const SAMPLE_ID = "01JT0000000000000000000SMP";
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

async function checkSample(
  t: PluginTest,
  settings: Settings,
  entry: ItemPageEntry,
  sample: Record<string, { slug: string; data: unknown }>,
) {
  const out: Problem[] = [];
  const main = settings.defaultLocale;
  for (const [locale, own] of Object.entries(sample) as [Locale, { slug: string; data: unknown }][]) {
    const saved = entry.page.itemLocale === "main" ? (sample[main] ?? own) : own;
    const item: PublishedItem = {
      id: SAMPLE_ID,
      locale: entry.page.itemLocale === "main" ? main : locale,
      slug: saved.slug,
      data: saved.data as Record<string, unknown>,
      publishedAt: t.clock.now(),
    };
    const at = `${entry.page.base}/${own.slug} (${locale})`;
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
 * Gives the problems, each naming the page and language; a test expects `[]`. The plugin is turned on.
 */
export async function checkSeo(t: PluginTest): Promise<Problem[]> {
  await t.turnOn();
  const { settings } = await getSettings(t.deps);
  const problems: Problem[] = [];
  for (const entry of itemPages(t.registry).filter((e) => e.pluginId === t.plugin.id)) {
    const samples = t.plugin.samples.find((s) => s.type.id === entry.type.id)?.items ?? [];
    if (samples.length === 0) problems.push(`${entry.page.base}: no samples to check (samples.add)`);
    for (const sample of samples) problems.push(...(await checkSample(t, settings, entry, sample)));
  }
  return problems;
}
