import type { Locale, Page, SiteCheckAnswer, SiteCheckItem, SiteDraftPart } from "@pagewell/schemas";
import { localeName } from "../core/locale-name";
import { pageKey } from "../pages/pages.api";

/** One thing to look at, with how the owner gets it fixed. `canShow`: a page that is written in this language. */
export type CheckLine = SiteCheckItem & { fix: string; canShow: boolean };
export type CheckGroup = { locale: Locale; items: CheckLine[] };

const FIX_HOME = "Ask your AI assistant to write one and to send it to you for approval as the home page.";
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
        const canShow = !!languages?.includes(locale);
        const fixPage = canShow ? FIX_MENU : fixLanguage(localeName(locale, uiLang));
        const fixOther = item.id === "home" ? FIX_HOME : FIX_LIST;
        return { ...item, canShow, fix: languages ? fixPage : fixOther };
      }),
    }))
    .filter((group) => group.items.length > 0);
}
