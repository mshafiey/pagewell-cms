import { type LookPart, listNameIn, SITE_TEXT_KEYS, type SiteChange } from "@pagewell/schemas";
import type { Actor } from "../../actor.js";
import type { Deps } from "../../deps.js";
import { listMenuRows } from "../menus/menus.repo.js";
import { listDraftHeads } from "./draft.repo.js";
import { listHeads } from "./lists.repo.js";
import { loadParts, storedSettings } from "./parts.js";
import { changeParts, requireEditor, toDraftPart } from "./site-draft.service.js";
import { listPageHeads, type PageHeadRow } from "./website.repo.js";
import { stillEmpty } from "./website-empty.js";

// The whole website for the owner's AI. It reads a short map and changes the site preview, never the
// live site: a person applies it (ADR 0021).

type State = "live" | "changed" | "new" | "removed";

/** A short map of the website as the site preview shows it: every part by its key, and what is changed. */
export async function getWebsiteMap(deps: Deps, actor: Actor) {
  requireEditor(actor);
  const settings = await storedSettings(deps);
  const [heads, pageRows, lists, menus, look] = await Promise.all([
    listDraftHeads(deps.db),
    listPageHeads(deps.db),
    listHeads(deps.db),
    listMenuRows(deps.db),
    loadParts(deps, settings, ["look"]),
  ]);
  const changed = heads.map(toDraftPart);
  const states = new Map(changed.map((p) => [p.key, p.state]));
  const stateOf = (key: string): State => states.get(key) ?? "live";
  const menuKeys = menus.map((m) => `menu:${m.key}:${m.locale}`);
  const newMenus = changed.filter((p) => p.key.startsWith("menu:") && !menuKeys.includes(p.key));
  return {
    languages: settings.locales,
    defaultLanguage: settings.defaultLocale,
    look: { key: "look", ...((look.get("look")?.data as LookPart | undefined)?.look ?? {}) },
    texts: { key: "texts", fields: SITE_TEXT_KEYS },
    theme: { key: "theme", state: stateOf("theme") },
    menus: [...menuKeys, ...newMenus.map((p) => p.key)].map((key) => ({ key, state: stateOf(key) })),
    pages: pagesOf(pageRows, stateOf),
    lists: lists.map((l) => ({
      key: `list:${l.id}`,
      type: l.type,
      name: listNameIn(l.texts, settings.defaultLocale, settings.defaultLocale) || null,
      entries: l.entries,
      ...(l.off && { off: true }),
      state: stateOf(`list:${l.id}`),
    })),
    // The AI sends the `rev` of a changed part back as `seen`, so it never overwrites what it did not read.
    changed: changed.map(({ key, state, rev }) => ({ key, state, rev })),
  };
}

/** One entry per page, with its title and slug in each language. */
function pagesOf(rows: PageHeadRow[], stateOf: (key: string) => State) {
  const pages = new Map<string, { key: string; state: State; title: object; slug: object }>();
  for (const row of rows) {
    const key = `page:${row.id}`;
    const page = pages.get(key) ?? { key, state: stateOf(key), title: {}, slug: {} };
    pages.set(key, {
      ...page,
      title: { ...page.title, [row.locale]: row.title },
      slug: { ...page.slug, [row.locale]: row.slug },
    });
  }
  return [...pages.values()];
}

const READ_AGAIN =
  "This part changed in the site preview since you read it (maybe the owner changed it). Read it again with get_website and send its new rev in seen";

/**
 * The AI's changes, in order, all or nothing, as one step. Every change runs through the same checks as the
 * owner's (`changeParts`). A part the preview already changed needs its `rev` in `seen`, so the AI never
 * overwrites a change it did not read.
 */
export async function changeWebsite(
  deps: Deps,
  actor: Actor,
  { changes, seen = {} }: { changes: SiteChange[]; seen?: Record<string, string> },
) {
  const done = await changeParts(deps, actor, changes, {
    revs: seen,
    onlyChanged: true,
    message: READ_AGAIN,
  });
  return {
    step: done.result.step,
    seen: done.result.seen,
    changed: done.subject ? `${done.label}: ${done.subject}` : done.label,
    changes: changes.length,
    parts: done.parts.map((p) => p.key),
    stillEmpty: stillEmpty(done.parts, done.settings.locales),
  };
}
