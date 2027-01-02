import {
  isDrawn,
  itemFields,
  pluginFormHtml,
  postData,
  type SectionMore,
  type SiteView,
  viewMediaIds,
} from "@pagewell/render";
import type { Block, Locale } from "@pagewell/schemas";
import { pluginBlock } from "../../blocks/plugin-blocks.js";
import type { Logger } from "../../logger.js";
import { pluginSettingsIn } from "../../plugins/settings.js";
import { isPluginOn } from "../../plugins/state.js";
import { type ItemReader, itemReader } from "../items/items.public.js";
import { listLiveCards, listLiveCardsPerCategory } from "./live.cards.js";
import type { LiveCardRow, ReadDeps } from "./live.rules.js";
import { loadMedia } from "./site-view.js";

// Block-data loaders (ADR 0047): a plugin block may read published content when its page is drawn,
// e.g. the newest posts of a category. Every loader of a page shares one small read budget, and what a
// loader returns goes through the same rules as a plugin item view: text escaped, links checked,
// photos made by core from a `mediaId`.

/** The most reads all the loaders of one page may make together (each read is one query). */
export const BLOCK_LOAD_READS = 6;
/** The most posts one read returns (per category for `postsByCategory`). */
export const BLOCK_POSTS_MAX = 12;

/** A published post as a block loader gets it. `mediaId` is the cover: the section gets its `photo`. */
export type BlockPost = {
  id: string;
  slug: string;
  url: string;
  title: string;
  summary?: string;
  publishedAt: string;
  /** The date in words of the page's language. */
  date: string;
  category: { id: string; name: string; url: string } | null;
  mediaId?: string;
};

/** Published rows only, in the page's language for posts. Each call is one query and counts. */
export type BlockReader = ItemReader & {
  /** The newest posts, of one category or of all; `featured: true` = only the featured ones. At most `BLOCK_POSTS_MAX`. */
  posts(query?: { categoryId?: string; featured?: boolean; limit?: number }): Promise<BlockPost[]>;
  /** The newest `perCategory` posts of each category, in one query, by category id. */
  postsByCategory(categoryIds: readonly string[], perCategory: number): Promise<Record<string, BlockPost[]>>;
  /** Posts by id, in the order asked (a post not live in this language is left out): a story an editor picked. */
  postsByIds(ids: readonly string[]): Promise<BlockPost[]>;
};

type Parser<T> = { safeParse(value: unknown): { success: true; data: T } | { success: false } };

/** What a block's loader gets: the section's own data, the page's language and published-only reads. */
export type BlockLoadCall<T> = {
  data: T;
  locale: Locale;
  read: BlockReader;
  /** The plugin's settings parsed by `schema` (the defaults when unset). */
  settings<S>(schema: Parser<S>): S;
};

const clampCount = (n: number | undefined) =>
  Math.min(Math.max(1, Math.trunc(n ?? BLOCK_POSTS_MAX) || 1), BLOCK_POSTS_MAX);

function postOf(site: SiteView, row: LiveCardRow): BlockPost {
  const { cover: _drawn, ...post } = postData(site, row);
  return { ...post, ...(row.coverId && { mediaId: row.coverId }) };
}

function postsReader(deps: ReadDeps, site: SiteView): Omit<BlockReader, keyof ItemReader> {
  const { locale } = site.ctx;
  const posts = (rows: readonly LiveCardRow[]) => rows.map((r) => postOf(site, r));
  return {
    async posts(query = {}) {
      const { categoryId, featured, limit } = query;
      return posts(
        await listLiveCards(deps, locale, {
          ...(categoryId && { categoryId }),
          ...(featured && { featured }),
          limit: clampCount(limit),
        }),
      );
    },
    async postsByCategory(categoryIds, perCategory) {
      const ids = [...new Set(categoryIds)].slice(0, BLOCK_POSTS_MAX);
      const rows = await listLiveCardsPerCategory(deps, locale, ids, clampCount(perCategory));
      const out = Object.fromEntries(ids.map((id): [string, BlockPost[]] => [id, []]));
      for (const row of rows) if (row.categoryId) out[row.categoryId]?.push(postOf(site, row));
      return out;
    },
    async postsByIds(ids) {
      const wanted = [...new Set(ids)].slice(0, BLOCK_POSTS_MAX);
      if (wanted.length === 0) return [];
      const rows = await listLiveCards(deps, locale, { ids: wanted, limit: wanted.length });
      const byId = new Map(rows.map((r) => [r.id, r]));
      return posts(wanted.flatMap((id) => byId.get(id) ?? []));
    },
  };
}

/** One reader for every loader of a page: past `BLOCK_LOAD_READS` calls, a read fails. */
export function blockReader(deps: ReadDeps, site: SiteView): BlockReader {
  const all: BlockReader = { ...itemReader(deps.db), ...postsReader(deps, site) };
  let used = 0;
  const counted = Object.entries(all).map(([name, fn]) => [
    name,
    (...args: unknown[]) => {
      if (++used > BLOCK_LOAD_READS)
        throw new Error(`The blocks of a page may read at most ${BLOCK_LOAD_READS} times`);
      return (fn as (...a: unknown[]) => unknown)(...args);
    },
  ]);
  return Object.fromEntries(counted) as BlockReader;
}

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

type LoadDeps = ReadDeps & { log?: Logger };

/** The visitor forms of the drawn plugin sections, by section id (ADR 0093). A form that fails is left out. */
function sectionForms({ log }: LoadDeps, site: SiteView, blocks: readonly Block[]): Map<string, string> {
  const { ctx, settings } = site;
  const forms = new Map<string, string>();
  for (const block of blocks) {
    const entry = pluginBlock(block.type);
    if (!entry?.form || !isDrawn(site, block) || !isPluginOn(settings.plugins, entry.pluginId)) continue;
    const { pluginId } = entry;
    try {
      const view = entry.form({
        data: block.data,
        locale: ctx.locale,
        settings: (schema) => pluginSettingsIn(settings, pluginId, schema),
      });
      const html = view && pluginFormHtml(view, `/api/public/plugins/${pluginId}/forms/${view.name}`, ctx);
      if (html) forms.set(block.id, html);
    } catch (e) {
      log?.warn("block.form_failed", { kind: block.type, error: String(e) });
    }
  }
  return forms;
}

/** What each drawn section of a plugin that is on loads, by section id; in page order, so the first sections get the reads. */
async function runLoaders(deps: LoadDeps, site: SiteView, blocks: readonly Block[]) {
  const loaded = new Map<string, Record<string, unknown>>();
  const { settings } = site;
  const jobs = blocks.flatMap((block) => {
    const entry = pluginBlock(block.type);
    const on = entry?.load && isDrawn(site, block) && isPluginOn(settings.plugins, entry.pluginId);
    return on && entry.load ? [{ block, pluginId: entry.pluginId, load: entry.load }] : [];
  });
  if (jobs.length === 0) return loaded;
  const read = blockReader(deps, site);
  for (const { block, pluginId, load } of jobs) {
    try {
      const got = await load({
        data: block.data,
        locale: site.ctx.locale,
        read,
        settings: (schema) => pluginSettingsIn(settings, pluginId, schema),
      });
      if (isRecord(got)) loaded.set(block.id, got);
    } catch (e) {
      // The section still shows its own fields; the plugin's author finds why in the log.
      deps.log?.warn("block.load_failed", { kind: block.type, error: String(e) });
    }
  }
  return loaded;
}

/**
 * What the plugin sections of a page load, ready for the theme: the loaders' data with the rules of a
 * plugin item view, the photos of every `mediaId` in it (one query), and core's own drawing of their
 * forms, which no loader can replace. No loader: no query.
 */
export async function pluginBlockData(
  deps: LoadDeps,
  site: SiteView,
  blocks: readonly Block[],
): Promise<SectionMore> {
  const loaded = await runLoaders(deps, site, blocks);
  const forms = sectionForms(deps, site, blocks);
  if (loaded.size === 0 && forms.size === 0) return loaded;
  const ids = viewMediaIds([...loaded.values()]).filter((id) => !site.ctx.media[id]);
  const media = { ...site.ctx.media, ...(ids.length > 0 && (await loadMedia(deps, site.ctx.locale, ids))) };
  const page = { locale: site.ctx.locale, media };
  const more = new Map([...loaded].map(([id, data]) => [id, itemFields(data, page)]));
  for (const [id, formHtml] of forms) more.set(id, { ...more.get(id), formHtml });
  return more;
}
