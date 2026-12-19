// The "get found" score: a few plain rules, no magic. Pure, so it is easy to test.

export type SeoFacts = {
  published: number;
  /** AI answer tools may read the site (settings `aiAccess.search`). */
  aiSearch: boolean;
  /** A search engine ownership code is set (settings `verification`). */
  ownershipVerified: boolean;
  photosWithoutAlt: number;
  missingDescription: number;
  longWithoutSummary: number;
};

/** Posts with a body longer than this (stored JSON size) should have a summary. */
export const LONG_BODY_CHARS = 4000;

const AUTO_POINTS = 50; // sitemap, titles, previews, labels: always on
const AI_POINTS = 16;
const OWNERSHIP_POINTS = 10;
const TIP_POINTS = 8; // three tips

export function seoScore(f: SeoFacts): number {
  if (f.published === 0) return 0; // nothing published: nothing to find
  const tips = [f.photosWithoutAlt, f.missingDescription, f.longWithoutSummary].filter((n) => n === 0).length;
  return (
    AUTO_POINTS +
    (f.aiSearch ? AI_POINTS : 0) +
    (f.ownershipVerified ? OWNERSHIP_POINTS : 0) +
    tips * TIP_POINTS
  );
}

/** A key the admin turns into words in the owner's language. */
export type SeoLevel = "great" | "good" | "getting_there";
export const seoLevel = (score: number): SeoLevel =>
  score >= 90 ? "great" : score >= 70 ? "good" : "getting_there";
