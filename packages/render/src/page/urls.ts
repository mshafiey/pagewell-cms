import { type Locale, type MediaVariantWidth, variantKey } from "@pagewell/schemas";

// Every address rule of the public site lives here.

/** A page of the site in one language: `/<locale>/<parts>/`. */
export const href = (locale: Locale, parts: readonly string[] = []) => `/${[locale, ...parts].join("/")}/`;
/** Media keys start with `media/` and are served at `/<key>`. */
export const mediaUrl = (key: string) => `/${key}`;

/**
 * The `srcset` of a stored photo: its smaller copies and the original, each with its width, so a phone
 * loads a small file. Undefined without copies (older or AI uploads) or without a known width: plain `src`.
 */
export function mediaSrcset(
  key: string,
  width: number | null | undefined,
  variants: readonly MediaVariantWidth[] = [],
) {
  if (!width) return undefined;
  const copies = variants.filter((w) => w < width);
  if (copies.length === 0) return undefined;
  return [...copies.map((w) => `${mediaUrl(variantKey(key, w))} ${w}w`), `${mediaUrl(key)} ${width}w`].join(
    ", ",
  );
}

/** How wide a photo shows: the page column (at most 1040 px), else the whole screen. */
export const PHOTO_SIZES = "(min-width: 1040px) 1040px, 100vw";
