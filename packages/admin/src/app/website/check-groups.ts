import type { Locale, Page, SiteDraftPart } from "@pagewell/schemas";
import { localeName } from "../core/locale-name";
import { pageKey } from "../pages/pages.api";
import type { SiteCheckAnswer } from "./website.api";

/** One thing to look at: what is wrong (`note`) and how the owner gets it fixed (`fix`). */
export type CheckLine = { id: string; name: string; note: string; fix: string; isPage: boolean };
export type CheckGroup = { locale: Locale; items: CheckLine[] };

const FIX_LIST = "Ask your AI assistant to fill this list, or to show it in a section.";
const FIX_MENU = "Ask your AI assistant to add this page to the main or footer menu.";
const fixLanguage = (language: string) => `Ask your AI assistant to write this page in ${language}.`;

/** The languages each page of the preview is written in: the changed page where there is one, else the live one. */
function pageLanguages(live: Page[], parts: SiteDraftPart[]): Map<string, string[]> {
  const pages = new Map(live.map((page) => [page.id, page.translations.map((t) => t.locale as string)]));
  for (const { key, names } of parts) {
    const id = key.slice(pageKey("").length);
    if (key === pageKey(id))
      pages.set(
        id,
        names.map((n) => n.locale),
      );
  }
  return pages;
}

/** The answer of the check as the screen shows it: only languages with something to look at. */
export function checkGroups(
  answer: SiteCheckAnswer,
  live: Page[],
  parts: SiteDraftPart[],
  uiLang?: string,
): CheckGroup[] {
  const pages = pageLanguages(live, parts);
  return Object.entries(answer)
    .map(([locale, items]) => ({
      locale: locale as Locale,
      items: items.map((item) => {
        const languages = pages.get(item.id);
        const fixPage = languages?.includes(locale) ? FIX_MENU : fixLanguage(localeName(locale, uiLang));
        return { ...item, isPage: !!languages, fix: languages ? fixPage : FIX_LIST };
      }),
    }))
    .filter((group) => group.items.length > 0);
}
