import type { Block, RichTextDoc, SiteDataList } from "@pagewell/schemas";
import type { ShownList } from "./lists.js";
import { pickedPage } from "./pick-page.js";
import { platformPieces } from "./platform.js";
import { hasNoFeatured, type SectionMore, sectionPosts } from "./section-posts.js";
import { itemFields, photoOf, richTextIn, sectionsData, withKindFields, withOwnFields } from "./sections.js";
import { postData, siteBase, withoutHtml } from "./site-data.js";
import type { CardRow, MediaRef, SiteView } from "./types.js";

// The site data of one route: `siteBase` and the route's own part, made from the rows the caller
// already read. A request never builds the whole site.

/** A page as `pageData` takes it. */
export type PageInput = { id: string; title: string; url: string; isHome: boolean; blocks: readonly Block[] };

/** A list as a page shows it: its words, and each entry's photo, link, email and stars. */
function shownListData(id: string, list: ShownList, media: Readonly<Record<string, MediaRef>>): SiteDataList {
  return {
    id,
    type: list.type,
    name: list.name,
    ...(list.text && { text: list.text }),
    entries: list.entries.map(({ id: entry, words, mediaId, link, email, stars }) => {
      const photo = photoOf(mediaId ? media[mediaId] : undefined);
      return {
        id: entry,
        ...withoutHtml(words),
        ...(photo && { photo }),
        ...(link && { url: link.href, ...(link.label && { linkLabel: link.label }) }),
        ...(email && { email }),
        ...(stars && { stars }),
      };
    }),
  };
}

/**
 * A page (or the home page) with its sections. The caller loads the page's lists into `site.ctx.lists`
 * first (else list sections are empty) and passes the newest posts its post sections asked for
 * (`postsWanted`) and what plugin sections loaded, shaped by the caller (`loaded`). In the editor's preview (`site.ctx.pick`) every word gets its address and hidden
 * sections stay.
 */
export function pageData(
  site: SiteView,
  page: PageInput,
  newest: ReadonlyMap<string, readonly CardRow[]> = new Map(),
  loaded: SectionMore = new Map(),
) {
  const { ctx } = site;
  const picked = ctx.pick ? pickedPage(page, ctx) : undefined;
  const media = picked?.media ?? ctx.media;
  const shown = Object.entries(ctx.lists ?? {}).filter(([, l]) => !l.off);
  const lists = Object.fromEntries(shown.map(([id, l]) => [id, shownListData(id, l, media)]));
  const blocks = picked?.blocks ?? page.blocks;
  // A section is a post kind or a platform kind, never both.
  const more: SectionMore = new Map([
    ...sectionPosts(site, page.blocks, newest),
    ...platformPieces(page.blocks, ctx),
    ...loaded,
  ]);
  const richText = picked?.richText ?? richTextIn(ctx);
  // The editor's preview keeps an empty section, so it can still be picked and changed.
  const empty = new Set(ctx.pick ? [] : page.blocks.filter((b) => hasNoFeatured(b, more)).map((b) => b.id));
  const drawn = blocks.filter((b) => !empty.has(b.id));
  const sections = sectionsData(drawn, { media, lists, richText, more });
  for (const section of sections) {
    withKindFields(section);
    withOwnFields(section);
  }
  const { blocks: _, ...own } = page;
  return { ...siteBase(site), page: { ...own, title: picked?.title ?? own.title, sections } };
}

/**
 * A live post's plugin fields as `post.fields.<plugin>` (a dash in the id becomes `_`, so a template
 * can name it), with the same rules as a plugin item's view: no raw `…Html`, links checked.
 */
function pluginFieldsData(
  site: SiteView,
  fields: Readonly<Record<string, Readonly<Record<string, unknown>>>>,
) {
  return Object.fromEntries(
    Object.entries(fields).map(([id, data]) => {
      const own = itemFields({ ...data }, site.ctx);
      withOwnFields(own); // a list entry without a field shows it empty, not the field around it
      return [id.replaceAll("-", "_"), own];
    }),
  );
}

/** A post with its body, tags, author, the posts before and after it and a few more of its category. */
export function postRouteData(
  site: SiteView,
  post: CardRow & { body: RichTextDoc; authorName?: string | null },
  more: {
    tags: { name: string; url?: string }[];
    cards: readonly CardRow[];
    older?: CardRow | undefined;
    newer?: CardRow | undefined;
    /** Plugin id → its fields of this live post (ADR 0056). */
    fields?: Readonly<Record<string, Readonly<Record<string, unknown>>>>;
  },
) {
  return {
    ...siteBase(site),
    post: {
      ...postData(site, post),
      ...(more.fields && { fields: pluginFieldsData(site, more.fields) }),
      bodyHtml: richTextIn(site.ctx)(post.body),
      tags: more.tags,
      ...(post.authorName && { author: post.authorName }),
      ...(more.older && { older: postData(site, more.older) }),
      ...(more.newer && { newer: postData(site, more.newer) }),
      more: more.cards
        .filter((r) => r.id !== post.id)
        .slice(0, 3)
        .map((r) => postData(site, r)),
    },
  };
}

type Link = { href: string };

/** A category page: its posts of this page, its tags, and the page numbers (`{{>pw.pager}}`). */
export function categoryRouteData(
  site: SiteView,
  category: { id: string; name: string; url: string; description?: string | null },
  rows: readonly CardRow[],
  total: number,
  view: {
    tags: (Link & { name: string; active: boolean })[];
    pages: (Link & { n: number; current: boolean })[];
    newerHref?: string;
    olderHref?: string;
  },
) {
  const { description, ...own } = category;
  return {
    ...siteBase(site),
    category: { ...own, ...(description && { description }) },
    posts: rows.map((r) => postData(site, r)),
    total,
    tags: view.tags.map((t) => ({ name: t.name, url: t.href, active: t.active })),
    pager: {
      pages: view.pages.map((p) => ({ n: p.n, url: p.href, current: p.current })),
      ...(view.newerHref && { newer: view.newerHref }),
      ...(view.olderHref && { older: view.olderHref }),
    },
  };
}

/** What a plugin item page or list shows of one item: its address and its view's data. */
export type ItemInput = { url: string; data: Record<string, unknown> };

const itemOf = (site: SiteView, { url, data }: ItemInput) => {
  const own = itemFields(data, site.ctx);
  return { ...own, url }; // the server's address wins
};

/** A plugin item page (ADR 0042): the item as `item`, with the site data and its form (ADR 0087). */
export function itemRouteData(site: SiteView, item: ItemInput & { title: string; formHtml?: string }) {
  const data = {
    ...itemOf(site, item),
    title: item.title,
    ...(item.formHtml && { formHtml: item.formHtml }),
  };
  withOwnFields(data);
  return { ...siteBase(site), item: data };
}

/** A plugin item list page: `list` (title, url), `find` (the plugin's filters, ADR 0106), `items`, `total` and `pager` (`{{>pw.pager}}`). */
export function itemListRouteData(
  site: SiteView,
  list: { title: string; url: string; find?: Record<string, unknown> },
  items: readonly ItemInput[],
  total: number,
  pager: { pages: (Link & { n: number; current: boolean })[]; newerHref?: string; olderHref?: string },
) {
  const shown = items.map((i) => itemOf(site, i));
  withOwnFields(shown);
  const { find, ...named } = list;
  const own = find && itemFields(find, site.ctx);
  if (own) withOwnFields(own);
  return {
    ...siteBase(site),
    list: named,
    ...(own && { find: own }),
    items: shown,
    total,
    pager: {
      pages: pager.pages.map((p) => ({ n: p.n, url: p.href, current: p.current })),
      ...(pager.newerHref && { newer: pager.newerHref }),
      ...(pager.olderHref && { older: pager.olderHref }),
    },
  };
}
