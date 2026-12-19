import { DEFAULT_AI_ACCESS } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { requirePermission } from "../../permissions/permissions.js";
import { getSettings } from "../settings/settings.service.js";
import {
  countLongWithoutSummary,
  countMissingDescription,
  countPhotosWithoutAlt,
  countPublished,
} from "./seo.repo.js";
import { type SeoFacts, type SeoLevel, seoLevel, seoScore } from "./seo.rules.js";

export type SeoHealth = { score: number; level: SeoLevel; facts: SeoFacts };

/** The "get found" screen: the score and the counts behind each tip. Read only: settings (cached) and 6 small queries. */
export async function getSeoHealth(deps: Deps, actor: Actor): Promise<SeoHealth> {
  requirePermission(actor, "posts:read");
  const { settings } = await getSettings(deps);
  const [published, photosWithoutAlt, missingDescription, longWithoutSummary] = await Promise.all([
    countPublished(deps.db),
    countPhotosWithoutAlt(deps.db),
    countMissingDescription(deps.db),
    countLongWithoutSummary(deps.db),
  ]);
  const facts: SeoFacts = {
    published,
    aiSearch: (settings.aiAccess ?? DEFAULT_AI_ACCESS).search,
    ownershipVerified: Boolean(settings.verification?.google || settings.verification?.bing),
    photosWithoutAlt,
    missingDescription,
    longWithoutSummary,
  };
  const score = seoScore(facts);
  return { score, level: seoLevel(score), facts };
}
