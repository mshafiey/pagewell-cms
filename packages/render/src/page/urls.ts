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

/**
 * How wide a photo shows in each place a theme can name (`sizes`), so the browser takes the smallest
 * stored copy that is sharp there. A place the theme does not name is the whole column.
 */
export const PICTURE_PLACES = {
  /** The page column. */
  "pw.picture": PHOTO_SIZES,
  /** Half the column beside a text; the whole screen on a phone. */
  "pw.pictureHalf": "(min-width: 1040px) 520px, (min-width: 720px) 50vw, 100vw",
  /** A card in a grid of three or more; two beside each other on a small screen, one on a phone. */
  "pw.pictureCard": "(min-width: 1040px) 340px, (min-width: 560px) 50vw, 100vw",
  /** A small picture in a long list. */
  "pw.pictureSmall": "120px",
} as const;

/**
 * The picture a page shares (`og:image`): the 1600 px copy when it is stored, else the photo itself.
 * A share preview never needs more, and the full photo may be many megabytes.
 */
export const shareImageUrl = (key: string, variants: readonly MediaVariantWidth[] | null = []) =>
  mediaUrl(variants?.includes(1600) ? variantKey(key, 1600) : key);
