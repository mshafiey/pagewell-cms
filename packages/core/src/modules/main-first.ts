import { sql } from "drizzle-orm";
import { settings } from "../db/schema/index.js";
import { DEFAULT_SETTINGS } from "./settings/settings.defaults.js";

// Translations have one order everywhere: the site's main language first, the others by code. So the
// first one is the text a list, an approval or a change step shows as the name of the thing.

/** A column of any select: the site's main language as stored, null while it is the default. No extra query. */
export const mainLocale = sql<
  string | null
>`(select s.value->>'$' from ${settings} s where s."key" = 'defaultLocale')`.as("main_locale");

export function mainFirst<T extends { locale: string }>(
  translations: readonly T[],
  stored: string | null | undefined,
): T[] {
  const main = stored ?? DEFAULT_SETTINGS.defaultLocale;
  const rank = (t: T) => (t.locale === main ? 0 : 1);
  return [...translations].sort((a, b) => rank(a) - rank(b) || a.locale.localeCompare(b.locale));
}
