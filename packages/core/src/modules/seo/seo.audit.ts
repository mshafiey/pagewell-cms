import { type AiAccess, DEFAULT_AI_ACCESS } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { getSettings } from "../settings/settings.service.js";
import {
  listLongWithoutSummary,
  listMissingDescription,
  listPhotosWithoutAlt,
  type SeoGapItem,
} from "./seo.repo.js";
import { getSeoHealth, type SeoHealth } from "./seo.service.js";

// What the owner's AI sees of SEO (read only): the "get found" score and settings, and a list of
// gaps with the items behind them. The AI fixes content only as drafts or proposals; the settings
// (AI access, ownership codes, the message to search engines) are the owner's to change in the admin panel.

/** Most items one gap names; `count` says how many there are in all. */
export const SEO_GAP_ITEMS = 10;

/** The SEO state: score, tips' counts, AI access, and which ownership codes are set (never the codes). */
export type SeoOverview = SeoHealth & {
  aiAccess: AiAccess;
  ownershipCodes: { google: boolean; bing: boolean };
  /** Bing and others get a message about each changed page (ADR 0104). */
  tellsSearchEngines: boolean;
};

export async function getSeoOverview(deps: Deps, actor: Actor): Promise<SeoOverview> {
  const health = await getSeoHealth(deps, actor);
  const { settings } = await getSettings(deps);
  return {
    ...health,
    aiAccess: settings.aiAccess ?? DEFAULT_AI_ACCESS,
    ownershipCodes: {
      google: Boolean(settings.verification?.google),
      bing: Boolean(settings.verification?.bing),
    },
    tellsSearchEngines: settings.tellSearchEngines ?? false,
  };
}

export type SeoGapKind =
  | "nothing_published"
  | "ai_search_off"
  | "no_ownership_code"
  | "missing_description"
  | "long_without_summary"
  | "photo_without_alt";

export type SeoGap = { kind: SeoGapKind; count: number; items: SeoGapItem[] };

/** The live site's SEO gaps, each with up to `SEO_GAP_ITEMS` items. A few small read queries. */
export async function checkSeoGaps(deps: Deps, actor: Actor): Promise<SeoOverview & { gaps: SeoGap[] }> {
  const overview = await getSeoOverview(deps, actor);
  const { facts } = overview;
  const [noDescription, noSummary, noAlt] = await Promise.all([
    facts.missingDescription ? listMissingDescription(deps.db, SEO_GAP_ITEMS) : [],
    facts.longWithoutSummary ? listLongWithoutSummary(deps.db, SEO_GAP_ITEMS) : [],
    facts.photosWithoutAlt ? listPhotosWithoutAlt(deps.db, SEO_GAP_ITEMS) : [],
  ]);
  const all: SeoGap[] = [
    { kind: "nothing_published", count: facts.published === 0 ? 1 : 0, items: [] },
    { kind: "ai_search_off", count: overview.aiAccess.search ? 0 : 1, items: [] },
    { kind: "no_ownership_code", count: facts.ownershipVerified ? 0 : 1, items: [] },
    { kind: "missing_description", count: facts.missingDescription, items: noDescription },
    { kind: "long_without_summary", count: facts.longWithoutSummary, items: noSummary },
    { kind: "photo_without_alt", count: facts.photosWithoutAlt, items: noAlt },
  ];
  return { ...overview, gaps: all.filter((g) => g.count > 0) };
}
