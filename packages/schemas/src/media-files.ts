// The media rules a browser needs too, with no Zod: the admin imports them without the schema code.

/** Allow-list. SVG is left out on purpose: it can carry scripts. */
export const MEDIA_MIME_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "application/pdf",
] as const;

/** The largest image file the library takes. A larger photo is fitted in the browser before it is sent. */
export const MEDIA_IMAGE_MAX_BYTES = 5 * 1024 * 1024;

/** Smaller copies of an image, made on the server or in the browser (ADR 0107). Only these widths are accepted. */
export const MEDIA_VARIANT_WIDTHS = [240, 480, 960, 1600] as const;
export type MediaVariantWidth = (typeof MEDIA_VARIANT_WIDTHS)[number];

/** The copies worth making for an image this wide: each fixed width narrower than it (never upscaled). */
export const variantWidthsFor = (width: number): MediaVariantWidth[] =>
  MEDIA_VARIANT_WIDTHS.filter((w) => w < width);

/** The height of a copy scaled down to `toWidth`, keeping the ratio; at least 1 px. */
export const scaledHeight = (width: number, height: number, toWidth: number): number =>
  Math.max(1, Math.round((height * toWidth) / width));

/** `media/2026/11/<ulid>.webp` → `media/2026/11/<ulid>-480.webp`: a copy is stored next to its original. */
export function variantKey(key: string, width: MediaVariantWidth): string {
  const dot = key.lastIndexOf(".");
  return `${key.slice(0, dot)}-${width}${key.slice(dot)}`;
}
