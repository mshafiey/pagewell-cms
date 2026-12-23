import type { ContentStatus, Locale, PostCounts } from "@pagewell/schemas";
import { inSiteLanguage, languageLabel, perLanguage } from "./site-languages";
import type { BadgeTone } from "./ui/badge";
import type { TabItem } from "./ui/tabs";
import type { Tint } from "./ui/tile";

/** Helpers shared by the Posts and Pages lists (and the dashboard). */

export type ContentTab = "all" | "draft" | "ai" | "review" | "scheduled" | "published" | "trash";

/** What each tab asks the list API for. */
export interface TabFilter {
  status?: ContentStatus;
  ai?: boolean;
  trashed?: boolean;
}

const FILTERS: Record<ContentTab, TabFilter> = {
  all: {},
  draft: { status: "draft" },
  ai: { status: "draft", ai: true },
  review: { status: "in_review" },
  scheduled: { status: "scheduled" },
  published: { status: "published" },
  trash: { trashed: true },
};

export function tabFilter(tab: ContentTab): TabFilter {
  return FILTERS[tab];
}

/** Status tabs with counts (no counts while they load or when they failed). */
export function contentTabs(c: PostCounts | null): TabItem[] {
  const all = c ? c.draft + c.in_review + c.scheduled + c.published : undefined;
  return [
    { id: "all", label: "All", count: all },
    { id: "draft", label: "Drafts", count: c?.draft },
    { id: "ai", label: "AI drafts", count: c?.aiDraft },
    { id: "review", label: "In review", count: c?.in_review },
    { id: "scheduled", label: "Scheduled", count: c?.scheduled },
    { id: "published", label: "Published", count: c?.published },
    { id: "trash", label: "Trash", count: c?.trash },
  ];
}

export const STATUS_TONES: Record<ContentStatus, BadgeTone> = {
  draft: "neutral",
  in_review: "info",
  scheduled: "warning",
  published: "success",
};

export const STATUS_LABELS: Record<ContentStatus, string> = {
  draft: "Draft",
  in_review: "In review",
  scheduled: "Scheduled",
  published: "Published",
};

export const LOCALE_LABELS: Record<Locale, string> = perLanguage(languageLabel);

/** The title in the site's main language, else the first translation's. */
export function entryTitle(entry: { translations: readonly { locale: Locale; title: string }[] }): string {
  const t = entry.translations;
  return inSiteLanguage(t)?.title ?? "(untitled)";
}

/** The name in the site's main language, else the first translation's (categories, tags). */
export function termName(term: { translations: readonly { locale: Locale; name: string }[] }): string {
  const t = term.translations;
  return inSiteLanguage(t)?.name ?? "";
}

const CHIP_TINTS: Tint[] = ["indigo", "blue", "violet", "pink", "amber", "teal", "cyan", "green", "orange"];

/** The same id always gets the same colour, so a category or person is easy to spot in the list. */
export function tintFor(id: string): Tint {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return CHIP_TINTS[h % CHIP_TINTS.length] as Tint;
}
