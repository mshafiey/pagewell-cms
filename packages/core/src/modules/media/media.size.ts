import type { MediaMimeType } from "@pagewell/schemas";

// The real pixel size from the file header, so a wrong size sent with an upload is never saved.
// Fixed-position reads for PNG and WebP; JPEG jumps from segment to segment (never over the pixel data).

export type PixelSize = { width: number; height: number };

const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.byteLength);
const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
const u24le = (v: DataView, at: number) => v.getUint16(at, true) | (v.getUint8(at + 2) << 16);

/** PNG: the IHDR chunk is always first; width and height are big-endian at 16 and 20. */
function pngSize(b: Uint8Array): PixelSize | null {
  if (b.length < 24 || tag(b, 12) !== "IHDR") return null;
  const v = view(b);
  return { width: v.getUint32(16), height: v.getUint32(20) };
}

/** JPEG: the first start-of-frame segment (SOF0–SOF15, not DHT, JPG or DAC) holds height, then width. */
function jpegSize(b: Uint8Array): PixelSize | null {
  const v = view(b);
  let at = 2;
  // At most 512 steps: a hostile file of fill bytes must not eat the CPU budget.
  for (let step = 0; step < 512 && at + 9 <= b.length && b[at] === 0xff; step++) {
    const marker = b[at + 1] ?? 0;
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
    if (isFrame) return { width: v.getUint16(at + 7), height: v.getUint16(at + 5) };
    if (marker === 0xda) return null; // pixel data starts: no frame header before it
    at += 2 + v.getUint16(at + 2);
  }
  return null;
}

/** WebP: the first chunk is VP8X (extended), VP8L (lossless) or "VP8 " (lossy). */
function webpSize(b: Uint8Array): PixelSize | null {
  if (b.length < 30) return null;
  const v = view(b);
  const kind = tag(b, 12);
  if (kind === "VP8X") return { width: u24le(v, 24) + 1, height: u24le(v, 27) + 1 };
  if (kind === "VP8L" && b[20] === 0x2f) {
    const bits = v.getUint32(21, true);
    return { width: (bits & 0x3fff) + 1, height: ((bits >>> 14) & 0x3fff) + 1 };
  }
  if (kind === "VP8 " && b[23] === 0x9d && b[24] === 0x01 && b[25] === 0x2a) {
    return { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
  }
  return null;
}

const READERS: Partial<Record<MediaMimeType, (b: Uint8Array) => PixelSize | null>> = {
  "image/png": pngSize,
  "image/jpeg": jpegSize,
  "image/webp": webpSize,
};

/** The pixel size in the file, or null when the type has no reader (AVIF, PDF) or the header is not readable. */
export function readPixelSize(body: ArrayBuffer, mimeType: MediaMimeType): PixelSize | null {
  const size = READERS[mimeType]?.(new Uint8Array(body)) ?? null;
  return size && size.width > 0 && size.height > 0 ? size : null;
}
