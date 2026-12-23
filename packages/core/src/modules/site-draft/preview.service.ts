import {
  type Brand,
  BrandSchema,
  isListBlock,
  type List,
  type Locale,
  type Menu,
  type PagePart,
  type Settings,
  type SitePreviewQuery,
} from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { findLivePage } from "../live/live.items.js";
import { pageBlocks } from "../live/page-doc.js";
import { findHomePageId, listDraftSlugs } from "./draft.repo.js";
import { type LoadedPart, loadParts, lookOf, storedSettings, type TextsPart } from "./parts.js";
import { requireEditor } from "./site-draft.service.js";

// One page as the site preview shows it: the live rows with the changes on top, not drawn yet.

export type SitePreview = {
  settings: Settings;
  /** The brand of the preview (the `look` part), checked again: it goes into the style tag. */
  brand: Brand;
  menus: { main: Menu["items"]; footer: Menu["items"] };
  /** Null = the front page of a site without a Home page. */
  page: { id: string; isHome: boolean; title: string; slug: string; blocks: unknown[] } | null;
  /** Addresses of the pages changed in the preview, for menu links (null = not there any more). */
  pageSlugs: Map<string, string | null>;
  /** The lists this page shows; one that is gone is left out. */
  lists: { id: string; data: List }[];
  /** The `rev` of every part on this page: goes back as `seen` with a change. */
  seen: Record<string, string>;
};

export async function getSitePreview(
  deps: Deps,
  actor: Actor,
  query: SitePreviewQuery,
): Promise<SitePreview> {
  requireEditor(actor);
  return previewRows(deps, query);
}

/** The site preview's rows of one page. NO permission check: only for a caller that already checked who may see
 *  drafts (`getSitePreview`, the signed theme preview link). Never in `@pagewell/core/public`. */
export async function previewRows(deps: Deps, { page, locale }: SitePreviewQuery): Promise<SitePreview> {
  const [settings, pageSlugs, homeId] = await Promise.all([
    storedSettings(deps),
    listDraftSlugs(deps.db, locale),
    page === "front" ? findHomePageId(deps.db) : undefined,
  ]);
  if (!settings.locales.includes(locale)) {
    throw new AppError("validation", "The website does not have this language", { locale: ["Not used"] });
  }
  const pageId = page === "front" ? homeId : page;
  const menuKey = (menu: string) => `menu:${menu}:${locale}`;
  const keys = ["look", "texts", menuKey("main"), menuKey("footer")];
  const parts = await loadParts(deps, settings, pageId ? [...keys, `page:${pageId}`] : keys);
  const shown = pageId ? pageIn(parts.get(`page:${pageId}`), pageId, locale) : null;
  const data = <T>(key: string) => (parts.get(key)?.data ?? null) as T | null;
  const lists = await loadParts(deps, settings, listKeysOf(shown?.blocks ?? []));
  const itemsOf = (menu: string) => data<Menu>(menuKey(menu))?.items ?? [];
  return {
    // The part holds all site texts: without any, the live ones must not show through.
    settings: { ...settings, siteTexts: undefined, ...data<TextsPart>("texts") },
    brand: BrandSchema.safeParse(data("look")).data ?? lookOf(settings),
    menus: { main: itemsOf("main"), footer: itemsOf("footer") },
    page: shown,
    lists: [...lists.values()].flatMap(({ key, data: list }) =>
      list ? [{ id: key.slice("list:".length), data: list as List }] : [],
    ),
    pageSlugs,
    seen: Object.fromEntries([...parts.values(), ...lists.values()].map((part) => [part.key, part.rev])),
  };
}

/** The part of each list a section of the page shows. */
function listKeysOf(blocks: unknown[]): string[] {
  const ids = pageBlocks(blocks, { withHidden: true }).blocks.flatMap((b) =>
    isListBlock(b) ? [b.data.listId] : [],
  );
  return [...new Set(ids)].map((id) => `list:${id}`);
}

function pageIn(part: LoadedPart | undefined, id: string, locale: Locale): SitePreview["page"] {
  const data = (part?.data ?? null) as PagePart | null;
  if (!part || !data) throw new AppError("not_found", "This page is not on the website");
  const isHome = part.isHome === true;
  const t = data.translations.find((x) => x.locale === locale);
  if (t) return { id, isHome, title: t.title, slug: t.slug, blocks: t.blocks };
  // As for visitors: without this language the front page has no sections of its own.
  if (isHome) return { id, isHome, title: "", slug: "", blocks: [] };
  throw new AppError("not_found", "This page is not translated into this language yet");
}

/** The page of the site preview at an address: a changed page by its new address, else a live page that was not
 *  changed (a changed one lives at its new address, or is gone). For the theme preview. */
export async function previewPageAt(deps: Deps, locale: Locale, slug: string): Promise<string | undefined> {
  const [changed, live] = await Promise.all([
    listDraftSlugs(deps.db, locale),
    findLivePage(deps, locale, slug),
  ]);
  for (const [id, at] of changed) if (at === slug) return id;
  return live && !changed.has(live.id) ? live.id : undefined;
}
