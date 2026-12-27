import type { MediaMimeType } from "@pagewell/schemas";

/**
 * Port for a smaller copy of a photo, made on the server (ADR 0107). Optional: a platform without one
 * leaves the copies to the browser of the person who uploads (ADR 0040).
 */
export type PictureSizes = {
  /**
   * The photo scaled down to `width` pixels, ratio kept, in the same type. Never scaled up.
   * Throws when the host cannot make it (a type it does not read, a limit, an outage).
   */
  resize(body: ArrayBuffer, mimeType: MediaMimeType, width: number): Promise<ArrayBuffer>;
};

/** Test fake: the first half of the file, so the copy keeps its type's first bytes and is smaller. */
export function halvingPictureSizes(): PictureSizes & { readonly made: { width: number }[] } {
  const made: { width: number }[] = [];
  return {
    made,
    async resize(body, _mimeType, width) {
      made.push({ width });
      return body.slice(0, Math.max(64, Math.floor(body.byteLength / 2)));
    },
  };
}
