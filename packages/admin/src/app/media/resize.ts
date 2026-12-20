import { type MediaVariantWidth, scaledHeight, variantWidthsFor } from "@pagewell/schemas";

// Smaller copies of a photo, made in the browser at upload time, so public pages can send a phone a
// small file (`srcset`). The server never resizes: that would not fit a Worker's CPU limit (ADR 0040).

export type ImageCopy = { width: MediaVariantWidth; blob: Blob };
export type PreparedImage = { width: number; height: number; copies: ImageCopy[] };

const QUALITY = 0.82;

/** The copies to make for an image of this size: each fixed width narrower than it, ratio kept. */
export const copySizes = (width: number, height: number) =>
  variantWidthsFor(width).map((w) => ({ width: w, height: scaledHeight(width, height, w) }));

/**
 * The server stores a copy only in the original's type and never larger than the original. A
 * browser that cannot encode the type (AVIF in most) hands back PNG instead: that copy is skipped.
 */
export const keepCopy = (copy: Blob, original: Blob) =>
  copy.type === original.type && copy.size > 0 && copy.size <= original.size;

/**
 * Reads the photo's size and draws its copies, one at a time to keep memory low. A canvas holds
 * pixels only, so no copy carries EXIF data such as the place a photo was taken.
 */
export async function prepareImage(file: Blob): Promise<PreparedImage> {
  const bitmap = await createImageBitmap(file);
  try {
    const copies: ImageCopy[] = [];
    for (const size of copySizes(bitmap.width, bitmap.height)) {
      const canvas = new OffscreenCanvas(size.width, size.height);
      canvas.getContext("2d")?.drawImage(bitmap, 0, 0, size.width, size.height);
      const blob = await canvas.convertToBlob({ type: file.type, quality: QUALITY });
      if (keepCopy(blob, file)) copies.push({ width: size.width, blob });
    }
    return { width: bitmap.width, height: bitmap.height, copies };
  } finally {
    bitmap.close();
  }
}
