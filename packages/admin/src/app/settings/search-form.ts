import type { UpdateSettingsInput } from "@pagewell/schemas";
import type { SiteSettings } from "../core/site-locales";

export type SearchForm = { google: string; bing: string; search: boolean; training: boolean };

export function searchForm({ settings: { verification, aiAccess } }: SiteSettings): SearchForm {
  return {
    google: verification?.google ?? "",
    bing: verification?.bing ?? "",
    search: aiAccess?.search ?? true,
    training: aiAccess?.training ?? false,
  };
}

export const isChanged = (before: SearchForm, form: SearchForm): boolean =>
  JSON.stringify(before) !== JSON.stringify(form);

/** What this person changed, on top of what the site has now. */
export function onTopOf(now: SearchForm, before: SearchForm, form: SearchForm): SearchForm {
  const mine = Object.entries(form).filter(([key, value]) => before[key as keyof SearchForm] !== value);
  return { ...now, ...Object.fromEntries(mine) };
}

/** The code itself, also when the person pasted the whole `<meta>` tag the search engine shows. */
export const codeOf = (pasted: string): string =>
  (/\bcontent\s*=\s*["']([^"']*)["']/i.exec(pasted)?.[1] ?? pasted).trim();

export function searchInput({ google, bing, search, training }: SearchForm): UpdateSettingsInput {
  const verification = {
    ...(google.trim() && { google: codeOf(google) }),
    ...(bing.trim() && { bing: codeOf(bing) }),
  };
  return { verification, aiAccess: { search, training } };
}
