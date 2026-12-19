import type { Locale } from "@pagewell/schemas";

// Every address rule of the public site lives here.

/** A page of the site in one language: `/<locale>/<parts>/`. */
export const href = (locale: Locale, parts: readonly string[] = []) => `/${[locale, ...parts].join("/")}/`;
/** Media keys start with `media/` and are served at `/<key>`. */
export const mediaUrl = (key: string) => `/${key}`;
