export type SeoFacts = {
  aiSearch: boolean;
  searchConsole: boolean;
  photosWithoutAlt: number;
  missingGoogleText: number;
  longWithoutSummary: number;
};

export interface Tip {
  id: "alt" | "google-text" | "summary";
  title: string;
  why: string;
  label: string;
  path: string;
}

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** One tip per open problem, each linking to the place that fixes it. */
export function buildTips(f: SeoFacts | undefined): Tip[] {
  if (!f) return [];
  const tips: Tip[] = [];
  if (f.photosWithoutAlt > 0)
    tips.push({
      id: "alt",
      title: `${plural(f.photosWithoutAlt, "photo has", "photos have")} no description`,
      why: "Google and screen readers use it to understand the photo.",
      label: "Fix photos",
      path: "/photos",
    });
  if (f.missingGoogleText > 0)
    tips.push({
      id: "google-text",
      title: `${plural(f.missingGoogleText, "page or post has", "pages and posts have")} no Google text`,
      why: "This is the text shown under your title in search results.",
      label: "Open posts",
      path: "/posts",
    });
  if (f.longWithoutSummary > 0)
    tips.push({
      id: "summary",
      title: `${plural(f.longWithoutSummary, "long post has", "long posts have")} no summary`,
      why: "A short summary helps people and AI tools see what the post is about.",
      label: "Open posts",
      path: "/posts",
    });
  return tips;
}
