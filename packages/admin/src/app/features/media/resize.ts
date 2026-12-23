import { MEDIA_VARIANT_WIDTHS, type MediaVariantWidth } from "@pagewell/schemas";

export const MAX_ORIGINAL_WIDTH = 1600;

/** Size after scaling down to `maxWidth`. Never scales up. */
export function fitWidth(width: number, height: number, maxWidth: number): { width: number; height: number } {
  if (width <= maxWidth) return { width, height };
  return { width: maxWidth, height: Math.max(1, Math.round((height * maxWidth) / width)) };
}

/** Variant widths that are smaller than the (already capped) original. */
export function variantWidthsFor(width: number): MediaVariantWidth[] {
  return MEDIA_VARIANT_WIDTHS.filter((w) => w < width);
}

/** `Holiday Photo.JPG` → `Holiday Photo.webp` */
export function webpName(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return `${dot > 0 ? filename.slice(0, dot) : filename}.webp`;
}

export interface ResizedImage {
  original: Blob;
  width: number;
  height: number;
  variants: { width: MediaVariantWidth; blob: Blob }[];
}

async function encode(bitmap: ImageBitmap, width: number, height: number): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  return canvas.convertToBlob({ type: "image/webp", quality: 0.82 });
}

/** Re-encodes an image as WebP (max 1600 px wide) and makes the smaller copies. Runs in the browser. */
export async function resizeImage(file: Blob): Promise<ResizedImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const size = fitWidth(bitmap.width, bitmap.height, MAX_ORIGINAL_WIDTH);
    const original = await encode(bitmap, size.width, size.height);
    const variants = await Promise.all(
      variantWidthsFor(size.width).map(async (width) => ({
        width,
        blob: await encode(bitmap, width, fitWidth(size.width, size.height, width).height),
      })),
    );
    return { original, ...size, variants };
  } finally {
    bitmap.close();
  }
}
