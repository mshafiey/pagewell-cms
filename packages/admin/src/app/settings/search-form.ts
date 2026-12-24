import type { UpdateSettingsInput } from "@pagewell/schemas";
import type { SiteSettings } from "../core/site-locales";

/** The ownership codes of Google and Bing. */
export type CodesForm = { google: string; bing: string };
/** What AI may read. */
export type AiForm = { search: boolean; training: boolean };

export const codesForm = ({ settings: { verification } }: SiteSettings): CodesForm => ({
  google: verification?.google ?? "",
  bing: verification?.bing ?? "",
});

export const aiForm = ({ settings: { aiAccess } }: SiteSettings): AiForm => ({
  search: aiAccess?.search ?? true,
  training: aiAccess?.training ?? false,
});

export const isChanged = <Form extends object>(before: Form, form: Form): boolean =>
  JSON.stringify(before) !== JSON.stringify(form);

/** What this person changed, on top of what the site has now. */
export function onTopOf<Form extends object>(now: Form, before: Form, form: Form): Form {
  const mine = Object.entries(form).filter(([key, value]) => before[key as keyof Form] !== value);
  return { ...now, ...Object.fromEntries(mine) };
}

/** The code itself, also when the person pasted the whole `<meta>` tag the search engine shows. */
export const codeOf = (pasted: string): string =>
  (/\bcontent\s*=\s*["']([^"']*)["']/i.exec(pasted)?.[1] ?? pasted).trim();

/** An empty code is left out, so an emptied one is removed. */
export const codesInput = ({ google, bing }: CodesForm): UpdateSettingsInput => ({
  verification: {
    ...(google.trim() && { google: codeOf(google) }),
    ...(bing.trim() && { bing: codeOf(bing) }),
  },
});

export const aiInput = (aiAccess: AiForm): UpdateSettingsInput => ({ aiAccess });
