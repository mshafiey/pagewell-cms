import { type Locale, listNameIn, type Menu } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { listDraftHeads } from "./draft.repo.js";
import { getSiteLists } from "./lists.service.js";
import { loadParts, storedSettings } from "./parts.js";
import { type CheckItem, type CheckPage, menuPageIds, missingIn, siteChecks } from "./site-check.js";
import { requireEditor, toDraftPart } from "./site-draft.service.js";
import { listPageHeads, type PageHeadRow } from "./website.repo.js";

// The editor's Check for the AI: the same rule (`siteChecks`), once per language of the site, as the
// owner sees it with that language chosen in "Edit my website".

const MENUS = ["main", "footer"];

export async function checkWebsite(deps: Deps, actor: Actor): Promise<Record<string, CheckItem[]>> {
  requireEditor(actor);
  const lists = await getSiteLists(deps, actor);
  const settings = await storedSettings(deps);
  const { locales, defaultLocale } = settings;
  const menuKeys = locales.flatMap((l) => MENUS.map((m) => `menu:${m}:${l}`));
  const [rows, heads, parts] = await Promise.all([
    listPageHeads(deps.db),
    listDraftHeads(deps.db),
    loadParts(deps, settings, menuKeys),
  ]);
  const removed = new Set(
    heads
      .map(toDraftPart)
      .filter((p) => p.state === "removed")
      .map((p) => p.key),
  );
  const shown = rows.filter((r) => !removed.has(`page:${r.id}`));
  const linksOf = (l: Locale) =>
    MENUS.flatMap((m) => (parts.get(`menu:${m}:${l}`)?.data as Menu | null | undefined)?.items ?? []);
  return Object.fromEntries(
    locales.map((l) => [
      l,
      siteChecks(
        lists.map((x) => ({
          id: x.id,
          name: listNameIn(x.texts, l, defaultLocale),
          entries: x.entries,
          used: x.usedOn.length > 0,
        })),
        pagesIn(shown, l, defaultLocale),
        menuPageIds(linksOf(l)),
      ),
    ]),
  );
}

/** One entry per page, named in the language, else the main one, else any. */
function pagesIn(rows: PageHeadRow[], l: Locale, main: Locale): CheckPage[] {
  const ids = [...new Set(rows.map((r) => r.id))];
  return ids.map((id) => {
    const own = rows.filter((r) => r.id === id);
    const title = (x: Locale) => own.find((r) => r.locale === x)?.title;
    return {
      id,
      name: title(l) || title(main) || own[0]?.title || "",
      isHome: own.some((r) => r.isHome === 1),
      ...(missingIn(own, l) && { missing: true }),
    };
  });
}
