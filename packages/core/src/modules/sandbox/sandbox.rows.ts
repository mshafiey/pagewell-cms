import {
  type BlockEnvelope,
  BlockEnvelopeSchema,
  type List,
  ListSchema,
  type Locale,
  type MenuItem,
  type MenuTarget,
  SAMPLE_AUTHOR_DOMAIN,
} from "@pagewell/schemas";
import { parseBlocks } from "../../blocks/registry.js";
import { type SampleItemIds, withItemIds } from "../../plugins/sample-refs.js";
import { translationRows } from "../search/search.index.js";
import type { IndexEntry } from "../search/search.repo.js";
import type { Sample, SampleList, SampleMenuItem } from "./sample.js";

// Pure: a sample → the rows to insert. Only the site's locales; fresh ids; dates from `now`.

const DAY = 86_400_000;

export type SampleContext = {
  locales: readonly Locale[];
  /** The site's main language: its list words stand in for missing ones in search. */
  defaultLocale: Locale;
  newId: () => string;
  now: string;
  authorId: string;
  /** Sample photo `ref` → its media id (sandbox.photos.ts). */
  mediaIds: ReadonlyMap<string, string>;
  /** Refs of the photos whose files the site does not ship: a post gets no cover from them. */
  missingPhotos?: ReadonlySet<string>;
  /** Plugin sample items by `ref`, for the blocks of plugin pages (ADR 0064). */
  itemIds: SampleItemIds;
};
type Kind = "category" | "tag" | "post" | "page" | "user" | "list";
type Helpers = {
  ctx: SampleContext;
  idOf: (kind: Kind, key: string) => string;
  each: <T>(t: Record<Locale, T>) => (T & { locale: Locale })[];
};

export function sampleRows(sample: Sample, ctx: SampleContext) {
  const ids = new Map<string, string>();
  const idOf: Helpers["idOf"] = (kind, key) => {
    const k = `${kind}:${key}`;
    if (!ids.has(k)) ids.set(k, ctx.newId());
    return ids.get(k) as string;
  };
  const each: Helpers["each"] = (t) => ctx.locales.map((locale) => ({ ...t[locale], locale }));
  const h = { ctx, idOf, each };
  const lists = listRows(sample, h);
  const posts = postRows(sample, h);
  const pages = pageRows(sample, h, lists);
  return {
    users: authorRows(sample, h),
    ...taxonomyRows(sample, h),
    ...posts,
    ...pages,
    lists,
    menus: menuRows(sample, h),
    index: [...posts.index, ...pages.index],
  };
}

export type SampleRows = ReturnType<typeof sampleRows>;

function authorRows(sample: Sample, { ctx, idOf }: Helpers) {
  return (sample.authors ?? []).map((a) => {
    const id = idOf("user", a.key);
    // Named by the fresh id, so a real account's name never blocks the load.
    return {
      id,
      username: id.toLowerCase(),
      email: `${id.toLowerCase()}${SAMPLE_AUTHOR_DOMAIN}`,
      displayName: a.name,
      status: "disabled" as const,
      createdAt: ctx.now,
    };
  });
}

function taxonomyRows(sample: Sample, { idOf, each }: Helpers) {
  const tags = sample.tags ?? [];
  return {
    categories: sample.categories.map((c) => ({
      id: idOf("category", c.key),
      parentId: null,
      icon: c.icon ?? null,
      color: c.color ?? null,
    })),
    categoryTranslations: sample.categories.flatMap((c) =>
      each(c.t).map((t) => ({ categoryId: idOf("category", c.key), ...t })),
    ),
    tags: tags.map((tag) => ({ id: idOf("tag", tag.key) })),
    tagTranslations: tags.flatMap((tag) => each(tag.t).map((t) => ({ tagId: idOf("tag", tag.key), ...t }))),
    postTags: sample.posts.flatMap((p) =>
      (p.tags ?? []).map((key) => ({ postId: idOf("post", p.key), tagId: idOf("tag", key) })),
    ),
  };
}

function postRows(sample: Sample, { ctx, idOf, each }: Helpers) {
  const known = new Set((sample.authors ?? []).map((a) => a.key));
  for (const p of sample.posts)
    if (p.author && !known.has(p.author)) throw new Error(`Sample post ${p.key} has no author ${p.author}`);
  const posts = sample.posts.map((p) => {
    const at = new Date(Date.parse(ctx.now) - p.daysAgo * DAY).toISOString();
    return {
      id: idOf("post", p.key),
      type: "post",
      status: "published" as const,
      authorId: p.author ? idOf("user", p.author) : ctx.authorId,
      categoryId: p.category ? idOf("category", p.category) : null,
      coverMediaId: p.cover && !ctx.missingPhotos?.has(p.cover.ref) ? mediaId(ctx, p.cover.ref) : null,
      publishedAt: at,
      createdAt: at,
      updatedAt: at,
    };
  });
  const postTranslations = sample.posts.flatMap((p) =>
    each(p.t).map((t) => ({ postId: idOf("post", p.key), ...t })),
  );
  const index: IndexEntry[] = sample.posts.map((p) => ({
    type: "post",
    id: idOf("post", p.key),
    rows: translationRows(postTranslations.filter((t) => t.postId === idOf("post", p.key))),
  }));
  return { posts, postTranslations, index };
}

type ListRow = { id: string; data: List; updatedAt: string };

function pageRows(sample: Sample, h: Helpers, lists: ListRow[]) {
  const { ctx, idOf, each } = h;
  const at = { publishedAt: ctx.now, createdAt: ctx.now, updatedAt: ctx.now };
  const pages = sample.pages.map((p) => ({
    id: idOf("page", p.key),
    status: "published" as const,
    authorId: ctx.authorId,
    isHome: p.home === true,
    ...at,
  }));
  const pageTranslations = sample.pages.flatMap((p) =>
    each(p.t).map(({ blocks, ...t }) => ({
      pageId: idOf("page", p.key),
      ...t,
      blocks: loadBlocks(blocks, t.locale, sample, h),
    })),
  );
  const shown = { byId: new Map(lists.map((l) => [l.id, l.data])), main: ctx.defaultLocale };
  const index: IndexEntry[] = sample.pages.map((p) => ({
    type: "page",
    id: idOf("page", p.key),
    rows: translationRows(
      pageTranslations.filter((t) => t.pageId === idOf("page", p.key)),
      shown,
    ),
  }));
  return { pages, pageTranslations, index };
}

/** Fresh block ids and real photo, category, list and item ids, checked like any saved page. */
function loadBlocks(blocks: readonly object[], locale: Locale, sample: Sample, h: Helpers): BlockEnvelope[] {
  const withIds = withItemIds(blocks, h.ctx.itemIds, locale).map((b) =>
    BlockEnvelopeSchema.parse({ ...withRealIds(b, sample, h), id: h.ctx.newId() }),
  );
  const parsed = parseBlocks(withIds);
  if (!parsed.ok) throw new Error(`Sample block is invalid: ${JSON.stringify(parsed.issues[0])}`);
  return parsed.blocks;
}

function listRows(sample: Sample, { ctx, idOf, each }: Helpers): ListRow[] {
  return (sample.lists ?? []).map((list, n) => ({
    id: idOf("list", String(n)),
    data: ListSchema.parse(listData(list, ctx, each)),
    updatedAt: ctx.now,
  }));
}

function listData({ type, t, entries }: SampleList, ctx: SampleContext, each: Helpers["each"]) {
  return {
    type,
    texts: each(t),
    entries: entries.map(({ t: words, ...same }) => ({
      id: ctx.newId(),
      ...same,
      texts: each(words as Record<Locale, object>),
    })),
  };
}

function menuRows(sample: Sample, { ctx, idOf }: Helpers) {
  const target = ({ to }: SampleMenuItem): MenuTarget => {
    if ("url" in to) return { kind: "url", href: to.url };
    return "page" in to
      ? { kind: "page", id: idOf("page", to.page) }
      : { kind: "category", id: idOf("category", to.category) };
  };
  const item = (m: SampleMenuItem, locale: Locale): MenuItem => ({
    label: m.label[locale],
    target: target(m),
    children: (m.children ?? []).map((c) => ({ label: c.label[locale], target: target(c) })),
  });
  const menus = [{ key: "main", items: sample.menu }];
  if (sample.footerMenu) menus.push({ key: "footer", items: sample.footerMenu });
  return menus.flatMap(({ key, items }) =>
    ctx.locales.map((locale) => ({
      id: ctx.newId(),
      key,
      locale,
      updatedAt: ctx.now,
      items: items.map((m) => item(m, locale)),
    })),
  );
}

function mediaId(ctx: SampleContext, ref: string): string {
  const id = ctx.mediaIds.get(ref);
  if (!id) throw new Error(`Sample photo ref has no photo: ${ref}`);
  return id;
}

/** Swaps the placeholder ids (`photoRef`, `categoryRef`, `listRef`) for the loaded ids. */
function withRealIds(block: object, sample: Sample, { ctx, idOf }: Helpers): object {
  const json = JSON.stringify(block).replace(/"0000000000(PH|CT|LS)(\d{14})"/g, (ref, kind, n: string) => {
    if (kind === "PH") return `"${mediaId(ctx, ref.slice(1, -1))}"`;
    if (kind === "LS") {
      if (!sample.lists?.[Number(n)]) throw new Error(`Sample list ref has no list: ${n}`);
      return `"${idOf("list", String(Number(n)))}"`;
    }
    const category = sample.categories[Number(n)];
    if (!category) throw new Error(`Sample category ref has no category: ${n}`);
    return `"${idOf("category", category.key)}"`;
  });
  return JSON.parse(json) as object;
}
