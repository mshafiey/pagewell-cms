import type { AiAccess, Locale } from "@pagewell/schemas";

// XML and text files of the live site (RSS, sitemap, robots).

const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export type FeedItem = { title: string; url: string; publishedAt: string; summary?: string | null };

export function buildRss(
  origin: string,
  locale: Locale,
  siteName: string,
  items: readonly FeedItem[],
): string {
  const entries = items.map((i) => {
    const desc = i.summary ? `<description>${esc(i.summary)}</description>` : "";
    return `<item><title>${esc(i.title)}</title><link>${esc(i.url)}</link><guid>${esc(i.url)}</guid><pubDate>${new Date(i.publishedAt).toUTCString()}</pubDate>${desc}</item>`;
  });
  const home = esc(new URL(`/${locale}/`, origin).href);
  return `<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0"><channel><title>${esc(siteName)}</title><link>${home}</link><description>${esc(siteName)}</description><language>${locale}</language>${entries.join("")}</channel></rss>\n`;
}

/** One sitemap address and, when known, when its live content last changed. */
export type SitemapEntry = { loc: string; lastmod?: string | undefined };

/** One locale's addresses (each page lists its other languages itself, with `hreflang` in the head). */
export function buildSitemap(entries: readonly SitemapEntry[]): string {
  const lastmod = (at: string | undefined) => (at ? `<lastmod>${esc(at)}</lastmod>` : "");
  const items = entries.map((e) => `<url><loc>${esc(e.loc)}</loc>${lastmod(e.lastmod)}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</urlset>\n`;
}

export function buildSitemapIndex(origin: string, locales: readonly Locale[]): string {
  const items = locales
    .map((l) => `<sitemap><loc>${esc(new URL(`/sitemap-${l}.xml`, origin).href)}</loc></sitemap>`)
    .join("");
  return `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${items}</sitemapindex>\n`;
}

const SEARCH_BOTS = ["OAI-SearchBot", "ChatGPT-User", "PerplexityBot", "Claude-SearchBot", "Claude-User"];
const TRAINING_BOTS = ["GPTBot", "ClaudeBot", "CCBot", "Google-Extended", "Applebot-Extended", "Bytespider"];

/** A list a visitor narrows (ADR 0106): its base and the names its address may carry. */
export type NarrowedList = { base: string; params: readonly string[] };

/**
 * robots.txt: everyone may read the site; AI crawlers follow the owner's two switches (training off by default). Crawlers stay out of
 * the narrowed lists: there is no end to them, each costs a read of all items, and the plain list has every item (ADR 0110).
 */
export function buildRobots(origin: string, ai: AiAccess, narrowed: readonly NarrowedList[] = []) {
  const closed = narrowed
    .flatMap(({ base, params }) => params.map((name) => `Disallow: /*/${base}/*?*${name}=\n`))
    .join("");
  const rule = (bots: readonly string[], allow: boolean) =>
    bots.map((b) => `User-agent: ${b}\n${allow ? `Allow: /\n${closed}` : "Disallow: /\n"}`).join("\n");
  const groups = [
    `User-agent: *\nAllow: /\nDisallow: /api/\n${closed}`,
    rule(SEARCH_BOTS, ai.search),
    rule(TRAINING_BOTS, ai.training),
  ];
  return `${groups.join("\n")}\nSitemap: ${new URL("/sitemap.xml", origin).href}\n`;
}

export type LlmsItem = { title: string; url: string; summary?: string | null };

/** One line of plain text: no Markdown or HTML characters can survive. */
const plain = (s: string) =>
  s
    .replace(/[\\`*_{}[\]()<>#|!]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

/** llms.txt: the pages and the latest posts as short Markdown lists for AI tools; an empty list is left out. */
export function buildLlms(
  siteName: string,
  lists: { pages: readonly LlmsItem[]; posts: readonly LlmsItem[] },
) {
  const line = (i: LlmsItem) => {
    const url = i.url.replace(/\(/g, "%28").replace(/\)/g, "%29");
    return `- [${plain(i.title)}](${url})${i.summary ? `: ${plain(i.summary)}` : ""}`;
  };
  const part = (title: string, items: readonly LlmsItem[]) =>
    items.length ? `\n## ${title}\n\n${items.map(line).join("\n")}\n` : "";
  return `# ${plain(siteName)}\n${part("Pages", lists.pages)}${part("Latest posts", lists.posts)}`;
}
