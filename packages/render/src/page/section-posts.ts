import { type Block, SLIDER_MAX } from "@pagewell/schemas";
import { postData } from "./site-data.js";
import type { CardRow, SiteView } from "./types.js";

// The posts a page's sections show: "latest posts" and a slider of posts. The caller reads the newest
// posts once per category the sections ask for (`postsWanted`); this shapes them per section.

/** What a section shows besides its own words, by section id. */
export type SectionMore = ReadonlyMap<string, Record<string, unknown>>;

/** Hidden sections are drawn in the editor's preview only. */
export const isDrawn = (site: SiteView, block: Block) => site.ctx.pick === true || !block.hidden;

/** How many newest posts each category (`""` = all) needs for these sections. */
export function postsWanted(site: SiteView, blocks: readonly Block[]): Map<string, number> {
  const need = new Map<string, number>();
  const ask = (key: string, n: number) => need.set(key, Math.max(n, need.get(key) ?? 0));
  for (const b of blocks) {
    if (!isDrawn(site, b)) continue;
    if (b.type === "latest-posts") ask(b.data.categoryId ?? "", b.data.count);
    if (b.type === "slider" && b.data.fromPosts) ask("", SLIDER_MAX);
  }
  return need;
}

/** A post as a slide: the same fields a photo slide has. */
const slideOf = (p: ReturnType<typeof postData>) => ({
  title: p.title,
  ...(p.summary && { caption: p.summary }),
  href: p.url,
  ...(p.cover && { photo: p.cover }),
});

/** The posts of each post section, from the newest posts by category key (`""` = all). */
export function sectionPosts(
  site: SiteView,
  blocks: readonly Block[],
  newest: ReadonlyMap<string, readonly CardRow[]>,
): SectionMore {
  const card = (r: CardRow) => postData(site, r);
  const more = (b: Block): Record<string, unknown> | undefined => {
    if (b.type === "latest-posts")
      return { posts: (newest.get(b.data.categoryId ?? "") ?? []).slice(0, b.data.count).map(card) };
    if (b.type === "slider" && b.data.fromPosts)
      return { slides: (newest.get("") ?? []).slice(0, b.data.count).map((r) => slideOf(card(r))) };
    return undefined;
  };
  return new Map(
    blocks.flatMap((b) => {
      const m = isDrawn(site, b) ? more(b) : undefined;
      return m ? [[b.id, m] as const] : [];
    }),
  );
}
