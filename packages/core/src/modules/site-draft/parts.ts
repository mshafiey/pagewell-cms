import {
  type List,
  type LookPart,
  type Menu,
  type PagePart,
  parseSitePartKey,
  type Settings,
} from "@pagewell/schemas";
import type { Deps } from "../../deps.js";
import { AppError } from "../../errors.js";
import { listMenuRows } from "../menus/menus.repo.js";
import { loadPages } from "../pages/pages.repo.js";
import { liveBrand } from "../settings/settings.defaults.js";
import { loadStoredSettings } from "../settings/settings.load.js";
import { findDraftParts, liveTimes } from "./draft.repo.js";
import { pairSections } from "./edit-section.js";
import { findLists } from "./lists.repo.js";
import { findLiveTheme } from "./theme.repo.js";

export type TextsPart = Pick<Settings, "siteName" | "siteTexts">;

/** A part as the preview shows it. `data` null = it does not exist (any more). */
export type LoadedPart = {
  key: string;
  data: unknown;
  /** The `rev` of the preview, or of the live part when nothing was changed yet. "" = a new part. */
  rev: string;
  liveAt: string;
  inDraft: boolean;
  /** The page served at "/": it cannot be removed. */
  isHome?: boolean;
};

export const lookOf = liveBrand;
export const textsOf = ({ siteName, siteTexts }: Settings): TextsPart => ({
  siteName,
  ...(siteTexts && { siteTexts }),
});

type LiveValue = { data: unknown; isHome?: boolean };

/** Live values of these parts. Reads each table only when a part of it is asked for. */
export async function loadLive(
  deps: Deps,
  settings: Settings,
  keys: string[],
): Promise<Map<string, LiveValue>> {
  const out = new Map<string, LiveValue>();
  const parts = keys.map((key) => ({ key, part: parseSitePartKey(key) }));
  const idsOf = (kind: "page" | "list") =>
    parts.flatMap(({ part }) => (part?.kind === kind ? [part.id] : []));
  const has = (kind: string) => parts.some(({ part }) => part?.kind === kind);
  const [menus, pages, lists, theme] = await Promise.all([
    has("menu") ? listMenuRows(deps.db) : [],
    loadPages(deps.db, idsOf("page")),
    findLists(deps.db, idsOf("list")),
    has("theme") ? findLiveTheme(deps.db) : null,
  ]);
  out.set("look", { data: lookOf(settings) });
  out.set("texts", { data: textsOf(settings) });
  for (const menu of menus) out.set(`menu:${menu.key}:${menu.locale}`, { data: menu });
  for (const page of pages) {
    if (page.status !== "published" || page.trashedAt) {
      throw new AppError(
        "conflict",
        "This page is not on the website. Publish it first, then change it here.",
      );
    }
    // Paired here, so the preview shows the ids that a change finds.
    const translations = pairSections(page.translations);
    out.set(`page:${page.id}`, { data: { translations }, isHome: page.isHome });
  }
  for (const list of lists) out.set(`list:${list.id}`, { data: list.data });
  if (theme) out.set("theme", { data: theme });
  return out;
}

/** The stored change of a part. The sections of a page are paired here too: a page can be saved with other ids per language. */
function draftData(key: string, stored: string | null): unknown {
  if (stored === null) return null;
  const data = JSON.parse(stored);
  if (parseSitePartKey(key)?.kind !== "page") return data;
  return { ...data, translations: pairSections((data as PagePart).translations) };
}

/** The preview's value of each part: the changed one, else the live one. */
export async function loadParts(
  deps: Deps,
  settings: Settings,
  keys: string[],
): Promise<Map<string, LoadedPart>> {
  // The time stamps first: a live change in between then shows as "changed meanwhile", never the other way.
  const times = await liveTimes(deps.db, keys);
  const drafts = new Map((await findDraftParts(deps.db, keys)).map((d) => [d.key, d]));
  const live = await loadLive(
    deps,
    settings,
    keys.filter((k) => !drafts.has(k)),
  );
  return new Map(
    keys.map((key): [string, LoadedPart] => {
      const draft = drafts.get(key);
      if (draft) {
        const data = draftData(key, draft.data);
        return [
          key,
          { key, data, rev: draft.rev, liveAt: draft.liveAt, inDraft: true, isHome: draft.isHome === 1 },
        ];
      }
      const liveAt = times.get(key) ?? "";
      const value = live.get(key);
      return [key, { key, rev: liveAt, liveAt, inDraft: false, ...(value ?? { data: null }) }];
    }),
  );
}

/** Settings straight from the database: the cached copy can be older than the time stamps the parts are compared with. */
export const storedSettings = async (deps: Deps) => (await loadStoredSettings(deps)).settings;

export type PartData = {
  look: LookPart;
  texts: TextsPart;
  menu: Menu;
  page: PagePart;
  list: List;
};
