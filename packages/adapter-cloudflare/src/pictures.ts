import type { PictureSizes } from "@pagewell/core/ports";
import type { ImagesBinding } from "./bindings.js";

// AVIF is read only on Cloudflare's Enterprise plan: such a photo keeps the copies its uploader's browser made.
const READABLE = new Set(["image/jpeg", "image/png", "image/webp"]);
// Without a quality Images writes a WebP copy about seven times larger (measured 2026-12-27: 168 KB against 24 KB
// for one 480 px copy). The admin's browser copies use the same 0.82 (ADR 0040). A PNG stays lossless.
const QUALITY = 82;
const LOSSY = new Set(["image/jpeg", "image/webp"]);

/**
 * The `PictureSizes` port over the Images binding. The work is done on Cloudflare's side, not in the
 * Worker's CPU time. A copy keeps the photo's type and is never wider than the photo (`scale-down`).
 */
export function bindingPictureSizes(images: ImagesBinding): PictureSizes {
  return {
    async resize(body, mimeType, width) {
      if (!READABLE.has(mimeType)) throw new Error(`Images does not read ${mimeType} here`);
      const stream = new Blob([body]).stream() as ReadableStream<Uint8Array>;
      const result = await images
        .input(stream)
        .transform({ width, fit: "scale-down" })
        .output({ format: mimeType, ...(LOSSY.has(mimeType) && { quality: QUALITY }) });
      const response = result.response();
      // A refused request (a plan limit, a broken file) comes back as an error page, not a picture.
      if (!response.ok) throw new Error(`Images answered ${response.status}`);
      return response.arrayBuffer();
    },
  };
}
