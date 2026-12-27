import {
  MEDIA_IMAGE_MAX_BYTES,
  MEDIA_MIME_TYPES,
  type MediaVariantWidth,
  scaledHeight,
  variantWidthsFor,
} from "@pagewell/schemas";

// What the browser does to a photo before and after it is sent (ADR 0107). The photo itself goes up
// as it is: only one too large for the library, or of a type the library does not take, is drawn
// again. The smaller copies are made by the server; the browser draws them only for a site whose
// host cannot (ADR 0040).

export type ImageCopy = { width: MediaVariantWidth; blob: Blob };
export type ImageSize = { width: number; height: number };

/** The browser's part of an upload. Tests give their own. */
export type ImageTools = {
  /** The photo as the library takes it: itself, or a WebP of it that fits. */
  fit(file: File): Promise<File>;
  size(file: Blob): Promise<ImageSize>;
  copies(file: Blob, widths: readonly MediaVariantWidth[]): Promise<ImageCopy[]>;
};

const QUALITY = 0.82;
// A photo too large as a file gets narrower in these steps until it fits.
const FIT_WIDTHS = [5000, 4000, 3200, 2400, 1600];

/** The copies to make for an image of this size: each fixed width narrower than it, ratio kept. */
export const copySizes = (
  width: number,
  height: number,
  widths: readonly MediaVariantWidth[] = variantWidthsFor(width),
) => widths.filter((w) => w < width).map((w) => ({ width: w, height: scaledHeight(width, height, w) }));

/**
 * The server stores a copy only in the original's type and never larger than the original. A
 * browser that cannot encode the type (AVIF in most) hands back PNG instead: that copy is skipped.
 */
export const keepCopy = (copy: Blob, original: Blob) =>
  copy.type === original.type && copy.size > 0 && copy.size <= original.size;

/** A photo goes up untouched when the library takes its type and its size. */
export const fitsAsItIs = (file: Pick<Blob, "type" | "size">) =>
  (MEDIA_MIME_TYPES as readonly string[]).includes(file.type) && file.size <= MEDIA_IMAGE_MAX_BYTES;

/** The widths to try for a photo that does not fit: its own first, then narrower ones. */
export const fitWidths = (width: number) => [width, ...FIT_WIDTHS.filter((w) => w < width)];

/** `Holiday Photo.JPG` → `Holiday Photo.webp` */
export function webpName(filename: string): string {
  const dot = filename.lastIndexOf(".");
  return `${dot > 0 ? filename.slice(0, dot) : filename}.webp`;
}

/** A canvas holds pixels only, so nothing drawn here carries EXIF data such as the place a photo was taken. */
async function draw(bitmap: ImageBitmap, width: number, height: number, type: string): Promise<Blob> {
  const canvas = new OffscreenCanvas(width, height);
  canvas.getContext("2d")?.drawImage(bitmap, 0, 0, width, height);
  return canvas.convertToBlob({ type, quality: QUALITY });
}

async function withBitmap<T>(file: Blob, use: (bitmap: ImageBitmap) => Promise<T>): Promise<T> {
  const bitmap = await createImageBitmap(file);
  try {
    return await use(bitmap);
  } finally {
    bitmap.close();
  }
}

export const browserImages: ImageTools = {
  async fit(file) {
    if (fitsAsItIs(file)) return file;
    return withBitmap(file, async (bitmap) => {
      let blob: Blob | null = null;
      for (const width of fitWidths(bitmap.width)) {
        blob = await draw(bitmap, width, scaledHeight(bitmap.width, bitmap.height, width), "image/webp");
        if (blob.size <= MEDIA_IMAGE_MAX_BYTES) break;
      }
      // Still too large at the last step: the server says so in its own words.
      return new File([blob ?? file], webpName(file.name), { type: "image/webp" });
    });
  },
  size: (file) => withBitmap(file, async (bitmap) => ({ width: bitmap.width, height: bitmap.height })),
  // One copy at a time, to keep memory low.
  copies: (file, widths) =>
    withBitmap(file, async (bitmap) => {
      const copies: ImageCopy[] = [];
      for (const size of copySizes(bitmap.width, bitmap.height, widths)) {
        const blob = await draw(bitmap, size.width, size.height, file.type);
        if (keepCopy(blob, file)) copies.push({ width: size.width, blob });
      }
      return copies;
    }),
};
