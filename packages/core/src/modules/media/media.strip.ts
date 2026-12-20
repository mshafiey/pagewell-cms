import type { MediaMimeType } from "@pagewell/schemas";

// Hidden photo data (EXIF with GPS, XMP, IPTC, text comments) removed from an original upload.
// Only segment and chunk headers are walked: no pixel is decoded or encoded, so quality stays and
// the CPU cost is tiny. Anything unexpected gives the input back unchanged: an upload never breaks.

type Part = Uint8Array;
const MAX_STEPS = 10_000;
const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));

function join(parts: Part[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out.buffer;
}

/** The Exif Orientation (1–8), 1 when absent. Throws (RangeError) on a broken Exif block. */
function exifOrientation(seg: Uint8Array): number {
  const v = new DataView(seg.buffer, seg.byteOffset + 10, seg.length - 10);
  const le = v.getUint16(0) === 0x4949; // "II"; else it must be "MM"
  if (!le && v.getUint16(0) !== 0x4d4d) throw new RangeError("Exif byte order");
  const ifd = v.getUint32(4, le);
  const count = v.getUint16(ifd, le);
  for (let i = 0; i < count; i++) {
    const e = ifd + 2 + i * 12;
    if (v.getUint16(e, le) === 0x0112) return v.getUint16(e + 8, le);
  }
  return 1;
}

/** A minimal big-endian Exif block holding only the Orientation, so phone photos stay upright. */
const orientationApp1 = (o: number) =>
  Uint8Array.of(
    ...[0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0], // APP1, length, "Exif\0\0"
    ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1], // "MM", 42, IFD at 8, one entry
    ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0], // Orientation SHORT, no next IFD
  );

const isJpegMeta = (marker: number) => marker === 0xe1 || marker === 0xed || marker === 0xfe;

/** The segments before the scan, and where the scan starts; null when the walk meets anything odd. */
function jpegSegments(b: Uint8Array): { segments: Part[]; scan: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const segments: Part[] = [];
  let at = 2;
  for (let step = 0; step < 512 && b[at] === 0xff; step++) {
    const marker = b[at + 1] ?? 0;
    if (marker === 0xda) return { segments, scan: at };
    if (marker === 0xff) {
      at += 1; // fill byte
      continue;
    }
    const end = at + 2 + v.getUint16(at + 2);
    if (end > b.length || (marker >= 0xd0 && marker <= 0xd9) || marker === 0x01) return null;
    segments.push(b.subarray(at, end));
    at = end;
  }
  return null;
}

/** JPEG: drops APP1 (Exif, XMP), APP13 (IPTC) and COM before the scan; keeps ICC (APP2) and pixels. */
function stripJpeg(b: Uint8Array): ArrayBuffer | null {
  const walk = jpegSegments(b);
  const exif = walk?.segments.find((seg) => seg[1] === 0xe1 && tag(seg, 4) === "Exif");
  const kept = walk?.segments.filter((seg) => !isJpegMeta(seg[1] ?? 0)) ?? [];
  if (!walk || kept.length === walk.segments.length) return null;
  const orientation = exif ? exifOrientation(exif) : 1;
  if (orientation > 1 && orientation <= 8)
    kept.splice(kept[0]?.[1] === 0xe0 ? 1 : 0, 0, orientationApp1(orientation));
  return join([b.subarray(0, 2), ...kept, b.subarray(walk.scan)]);
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

/** PNG: drops the Exif, text and time chunks; every other chunk is kept byte for byte. */
function stripPng(b: Uint8Array): ArrayBuffer | null {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const parts: Part[] = [b.subarray(0, 8)];
  let at = 8;
  for (let step = 0; step < MAX_STEPS; step++) {
    const end = at + 12 + v.getUint32(at);
    const type = tag(b, at + 4);
    if (end > b.length) return null;
    if (!PNG_DROP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type === "IEND") return parts.length === step + 2 ? null : join([...parts, b.subarray(at)]);
  }
  return null;
}

/** WebP: drops the EXIF and XMP chunks of an extended file, clears their flags, fixes the RIFF size. */
function stripWebp(b: Uint8Array): ArrayBuffer | null {
  const v = new DataView(b.buffer, b.byteOffset, b.length);
  const riffEnd = 8 + v.getUint32(4, true);
  if (tag(b, 12) !== "VP8X" || v.getUint32(16, true) !== 10 || riffEnd > b.length) return null;
  const vp8x = b.slice(12, 30);
  const parts: Part[] = [b.slice(0, 12), vp8x];
  let at = 30;
  let dropped = false;
  for (let step = 0; step < MAX_STEPS && at < riffEnd; step++) {
    const size = v.getUint32(at + 4, true);
    const end = at + 8 + size + (size & 1); // chunks are padded to an even length
    if (end > riffEnd) return null;
    const type = tag(b, at);
    if (type === "EXIF" || type === "XMP ") dropped = true;
    else parts.push(b.subarray(at, end));
    at = end;
  }
  if (at !== riffEnd || !dropped) return null;
  vp8x[8] = (vp8x[8] ?? 0) & ~0x0c; // the EXIF and XMP flag bits
  const out = join([...parts, b.subarray(riffEnd)]);
  new DataView(out).setUint32(4, out.byteLength - 8 - (b.length - riffEnd), true);
  return out;
}

const STRIPPERS: Partial<Record<MediaMimeType, (b: Uint8Array) => ArrayBuffer | null>> = {
  "image/jpeg": stripJpeg,
  "image/png": stripPng,
  "image/webp": stripWebp,
};

/** The file without hidden photo data, or the same buffer when there is none, the type is not handled or the file is odd. */
export function stripMetadata(body: ArrayBuffer, mimeType: MediaMimeType): ArrayBuffer {
  const strip = STRIPPERS[mimeType];
  try {
    return strip?.(new Uint8Array(body)) ?? body;
  } catch {
    return body; // a header pointed past the end (RangeError)
  }
}
