import type { MediaMimeType } from "@pagewell/schemas";

// A file that was cut in the middle has a good header, so the type and pixel-size checks pass and
// a broken photo lands in the library. Used for the AI's uploads (`media.once.ts`, at most 700 KB). Only the
// last bytes are read here: no decode, no CPU cost to speak of.

/** The end mark must be this close to the end: a mark deeper in the file (a thumbnail, a text) does not count. */
const TAIL = 16;

/** True when `pattern` is somewhere in the last `TAIL` bytes. */
function tailHas(b: Uint8Array, pattern: number[]): boolean {
  for (let at = b.length - pattern.length; at >= Math.max(0, b.length - TAIL); at--) {
    if (pattern.every((byte, i) => b[at + i] === byte)) return true;
  }
  return false;
}

const chunkType = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at + 4, at + 8));

/**
 * The smallest zlib stream that can hold one pixel row (a 1×1 image is 2 raw bytes: the filter and the pixel):
 * 2 header bytes, 4 of deflate data (3 bits block header, two 8-bit literals, 7 bits end), 4 of checksum.
 */
const MIN_IDAT_BYTES = 10;

/**
 * The image data of a PNG is one zlib stream. Its first two bytes say so: method 8 (deflate) in
 * the low four bits, a window size of at most 7 in the high four, no preset dictionary (PNG has none), and the
 * two bytes as one number divide by 31. The data after them is not decoded.
 */
const isZlibHeader = (cmf: number, flg: number) =>
  (cmf & 0x0f) === 8 && cmf >> 4 <= 7 && (flg & 0x20) === 0 && ((cmf << 8) | flg) % 31 === 0;

/**
 * A PNG needs image data. Walks the chunk headers (length, type) from byte 8 and adds up the IDAT
 * lengths, and checks that the data starts like a zlib stream; too few bytes before IEND, or a length
 * that points past the file, means there is none. At most 512 steps, no decode.
 */
function pngHasData(b: Uint8Array): boolean {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength);
  const start: number[] = [];
  let data = 0;
  let at = 8;
  for (let step = 0; step < 512 && at + 8 <= b.length; step++) {
    const type = chunkType(b, at);
    const length = v.getUint32(at);
    if (type === "IEND" || at + 12 + length > b.length) return false;
    if (type === "IDAT") {
      start.push(...b.subarray(at + 8, at + 8 + Math.min(length, 2 - start.length)));
      data += length;
    }
    if (data >= MIN_IDAT_BYTES) return isZlibHeader(start[0] ?? 0, start[1] ?? 0);
    at += 12 + length; // length, type, data, CRC
  }
  return false;
}

/** PNG: there is image data, and the last chunk is IEND. */
const pngWhole = (b: Uint8Array) => tailHas(b, [0x49, 0x45, 0x4e, 0x44]) && pngHasData(b);

/** Markers with no length after them: TEM and the restart marks RST0–RST7. */
const bare = (marker: number) => marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7);

/** In scan data: the place of the next real marker (FF then not 00, not a restart mark, not a fill FF). */
function scanEnd(b: Uint8Array, from: number): number {
  let at = from;
  while (at + 1 < b.length) {
    const next = b[at + 1] ?? 0;
    if (b[at] === 0xff && next !== 0 && next !== 0xff && !bare(next)) return at;
    at++;
  }
  return b.length;
}

/** Where the segment at `at` ends (after its scan data for a start-of-scan), or -1 when it is broken. */
function segmentEnd(b: Uint8Array, at: number, marker: number): number {
  if (at + 3 >= b.length) return -1;
  const length = ((b[at + 2] ?? 0) << 8) | (b[at + 3] ?? 0);
  if (length < 2) return -1;
  return marker === 0xda ? scanEnd(b, at + 2 + length) : at + 2 + length;
}

/**
 * True when the segments lead to the end mark (FFD9), whatever comes after it. A thumbnail's end
 * mark sits inside a segment and is stepped over. One pass over the bytes, no decode.
 */
function jpegReachesEnd(b: Uint8Array): boolean {
  let at = 2;
  while (at >= 0 && at + 1 < b.length && b[at] === 0xff) {
    const marker = b[at + 1] ?? 0;
    if (marker === 0xd9) return true;
    // A second FF is a fill byte.
    if (marker === 0xff) at += 1;
    else if (bare(marker)) at += 2;
    else at = segmentEnd(b, at, marker);
  }
  return false;
}

/** JPEG: the end-of-image marker (FFD9) closes the file, or the file is whole with other bytes after it. */
const jpegWhole = (b: Uint8Array) => tailHas(b, [0xff, 0xd9]) || jpegReachesEnd(b);
/** WebP: the RIFF header says how long the file is (bytes 4–7, without the first 8). */
function webpWhole(b: Uint8Array): boolean {
  if (b.length < 12) return false;
  const extra = b.length - (new DataView(b.buffer, b.byteOffset, b.byteLength).getUint32(4, true) + 8);
  return extra >= 0 && extra <= TAIL;
}

const CHECKS: Partial<Record<MediaMimeType, (b: Uint8Array) => boolean>> = {
  "image/png": pngWhole,
  "image/jpeg": jpegWhole,
  "image/webp": webpWhole,
};

/** False when the file clearly stops before its end. Types with no check (AVIF, PDF) are never refused here. */
export function isWholeFile(body: ArrayBuffer, mimeType: MediaMimeType): boolean {
  return CHECKS[mimeType]?.(new Uint8Array(body)) ?? true;
}
