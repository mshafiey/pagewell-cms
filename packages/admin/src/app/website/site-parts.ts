import type { Page, SiteDraftPart, SiteDraftStep } from "@pagewell/schemas";
import { localeName } from "../core/locale-name";
import { pageKey } from "../pages/pages.api";

type Named = { locale: string }[];

/** The entry in `locale`, else the first one. */
const inLocale = <T extends Named>(all: T, locale: string): T[number] | undefined =>
  all.find((one) => one.locale === locale) ?? all[0];

/** A changed part of the website in plain words, like "Page: About us". */
export function partLabel({ key, names }: SiteDraftPart, locale: string, uiLang?: string): string {
  const [kind, menu, language = ""] = key.split(":");
  const name = inLocale(names, locale)?.name ?? "without a name";
  switch (kind) {
    case "look":
      return "Look, opening hours and time zone";
    case "texts":
      return "Site texts";
    case "theme":
      return "Theme";
    case "menu":
      return `Menu "${menu}", ${localeName(language, uiLang)}`;
    case "page":
      return `Page: ${name}`;
    case "list":
      return `List: ${name}`;
    default:
      return key;
  }
}

/** The id of the page a changed part is about, when the preview can show it. */
export function pageOf({ key, state }: SiteDraftPart): string | null {
  return key.startsWith(pageKey("")) && state !== "removed" ? key.slice(pageKey("").length) : null;
}

export type PageChoice = { id: string; name: string };

/** The pages the preview can show, as it names them: the front page, the live ones, then the new ones. */
export function pageChoices(live: Page[], parts: SiteDraftPart[], locale: string): PageChoice[] {
  const changed = new Map(parts.map((part) => [part.key, part]));
  const kept = live.flatMap((page) => {
    const part = changed.get(pageKey(page.id));
    if (page.isHome || part?.state === "removed") return [];
    const name = part ? inLocale(part.names, locale)?.name : inLocale(page.translations, locale)?.title;
    return { id: page.id, name: name ?? page.id };
  });
  const isLive = new Set(live.map((page) => page.id));
  const added = parts.flatMap((part) => {
    const id = pageOf(part);
    return id && !isLive.has(id) ? { id, name: inLocale(part.names, locale)?.name ?? id } : [];
  });
  return [{ id: "front", name: "Front page" }, ...kept, ...added];
}

/** The step Redo brings back: the oldest undone one (`steps` are newest first). */
export const nextRedo = (steps: SiteDraftStep[]) => steps.filter((s) => s.undone).at(-1);

/** A step in words, with who made it when that was the AI. */
export const stepLabel = ({ label, subject, viaAi }: SiteDraftStep) =>
  `${label}${subject ? `: ${subject}` : ""}${viaAi ? " (by your AI)" : ""}`;
