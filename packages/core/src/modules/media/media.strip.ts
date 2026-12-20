import type { MediaMimeType } from "@pagewell/schemas";

// Hidden photo data (EXIF with GPS, XMP, IPTC, text comments) removed from an original upload.
// Only segment and chunk headers are walked: no pixel is decoded or encoded, so quality stays and
// the CPU cost is tiny. Anything unexpected gives the input back unchanged: an upload never breaks.

type Part = Uint8Array;
const MAX_STEPS = 10_000;
/** JPEG: 0xFF bytes looked at inside the image data. A photo has far fewer; a hostile file stops here. */
const MAX_SCAN_STEPS = 200_000;
const tag = (b: Uint8Array, at: number) => String.fromCharCode(...b.subarray(at, at + 4));
const view = (b: Uint8Array) => new DataView(b.buffer, b.byteOffset, b.length);

function join(parts: Part[]): ArrayBuffer {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) {
    out.set(p, at);
    at += p.length;
  }
  return out.buffer;
}

/** The Orientation (1–8) of an Exif block, with or without the "Exif\0\0" lead; 1 when absent. Throws when broken. */
function exifOrientation(data: Uint8Array): number {
  const v = view(tag(data, 0) === "Exif" ? data.subarray(6) : data);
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

const turned = (o: number) => o > 1 && o <= 8;

/** A 26-byte big-endian Exif (TIFF) block holding only the Orientation, so phone photos stay upright. */
const orientationExif = (o: number) =>
  Uint8Array.of(
    ...[0x4d, 0x4d, 0, 42, 0, 0, 0, 8, 0, 1], // "MM", 42, IFD at 8, one entry
    ...[0x01, 0x12, 0, 3, 0, 0, 0, 1, 0, o, 0, 0, 0, 0, 0, 0], // Orientation SHORT, no next IFD
  );

const isJpegMeta = (marker: number) => marker === 0xe1 || marker === 0xed || marker === 0xfe;

/** The next marker after image data: skips stuffed 0xFF00, restart markers and fill bytes. -1 when odd. */
function nextMarker(b: Uint8Array, from: number, budget: { left: number }): number {
  let at = from;
  while (budget.left-- > 0) {
    at = b.indexOf(0xff, at);
    const next = b[at + 1] ?? -1;
    if (at < 0 || next < 0) return -1;
    if (next !== 0 && next !== 0xff && (next < 0xd0 || next > 0xd7)) return at;
    at += next === 0xff ? 1 : 2;
  }
  return -1;
}

/** The end of the segment at `at`, or -1 for a marker with no length (or a cut file). */
function segmentEnd(b: Uint8Array, at: number, marker: number): number {
  const end = at + 2 + view(b).getUint16(at + 2);
  const bare = (marker >= 0xd0 && marker <= 0xd8) || marker === 0x01;
  return end > b.length || bare ? -1 : end;
}

/** The metadata segments ([start, end)), the first Exif orientation and where the image ends (after EOI). */
function jpegMeta(b: Uint8Array, start: number) {
  const drops: [number, number][] = [];
  const budget = { left: MAX_SCAN_STEPS };
  let [at, orientation] = [start, 1];
  for (let step = 0; step < 1024 && at >= 0 && b[at] === 0xff; step++) {
    const marker = b[at + 1] ?? 0;
    if (marker === 0xd9) return { drops, orientation, end: at + 2 };
    const end = segmentEnd(b, at, marker);
    if (end < 0) return null;
    if (isJpegMeta(marker)) {
      const exif = marker === 0xe1 && orientation === 1 && tag(b, at + 4) === "Exif";
      if (exif) orientation = exifOrientation(b.subarray(at + 4, end));
      drops.push([at, end]);
    }
    at = marker === 0xda ? nextMarker(b, end, budget) : end;
  }
  return null;
}

/**
 * JPEG: drops APP1 (Exif, XMP), APP13 (IPTC) and COM anywhere up to the end of the image, also
 * between the scans of a progressive photo; keeps ICC (APP2), every table and the image data.
 */
function stripJpeg(b: Uint8Array): ArrayBuffer | null {
  const start = b[3] === 0xe0 ? 4 + view(b).getUint16(4) : 2; // a new Exif goes after SOI and JFIF
  const meta = jpegMeta(b, start);
  if (!meta || (meta.drops.length === 0 && meta.end === b.length)) return null;
  const parts: Part[] = [b.subarray(0, start)];
  if (turned(meta.orientation)) {
    parts.push(
      Uint8Array.of(0xff, 0xe1, 0, 34, 0x45, 0x78, 0x69, 0x66, 0, 0),
      orientationExif(meta.orientation),
    );
  }
  let from = start;
  for (const [at, end] of meta.drops) {
    parts.push(b.subarray(from, at));
    from = end;
  }
  // Bytes after EOI (a second preview or a video, with its own Exif) are dropped: a page shows the still photo.
  return join([...parts, b.subarray(from, meta.end)]);
}

function crc32(bytes: Uint8Array): number {
  let c = ~0;
  for (const x of bytes) {
    c ^= x;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c >>> 0;
}

/** A PNG eXIf chunk with only the Orientation, its CRC over the type and data. */
function pngOrientation(o: number): Part {
  const chunk = new Uint8Array(38);
  const v = view(chunk);
  v.setUint32(0, 26);
  chunk.set([0x65, 0x58, 0x49, 0x66], 4); // "eXIf"
  chunk.set(orientationExif(o), 8);
  v.setUint32(34, crc32(chunk.subarray(4, 34)));
  return chunk;
}

const PNG_DROP = new Set(["eXIf", "tEXt", "zTXt", "iTXt", "tIME"]);

/** PNG: drops the Exif, text and time chunks (a turned photo keeps a new orientation-only eXIf). */
function stripPng(b: Uint8Array): ArrayBuffer | null {
  const v = view(b);
  const parts: Part[] = [b.subarray(0, 8)];
  let [at, orientation] = [8, 1];
  for (let step = 0; step < MAX_STEPS; step++) {
    const end = at + 12 + v.getUint32(at);
    const type = tag(b, at + 4);
    if (end > b.length) return null;
    if (type === "eXIf" && orientation === 1) orientation = exifOrientation(b.subarray(at + 8, end - 4));
    if (!PNG_DROP.has(type)) parts.push(b.subarray(at, end));
    at = end;
    if (type !== "IEND") continue;
    if (parts.length === step + 2) return null; // nothing dropped
    // Before the image data, after IHDR, where viewers read it.
    if (turned(orientation)) parts.splice(2, 0, pngOrientation(orientation));
    return join([...parts, b.subarray(at)]);
  }
  return null;
}

/** The WebP chunks after VP8X without EXIF and XMP, and the first Exif orientation; null when odd or clean. */
function webpChunks(b: Uint8Array, riffEnd: number) {
  const v = view(b);
  const kept: Part[] = [];
  let [at, orientation, dropped] = [30, 1, false];
  for (let step = 0; step < MAX_STEPS && at < riffEnd; step++) {
    const size = v.getUint32(at + 4, true);
    const end = at + 8 + size + (size & 1); // chunks are padded to an even length
    if (end > riffEnd) return null;
    const type = tag(b, at);
    if (type === "EXIF" && orientation === 1)
      orientation = exifOrientation(b.subarray(at + 8, at + 8 + size));
    if (type === "EXIF" || type === "XMP ") dropped = true;
    else kept.push(b.subarray(at, end));
    at = end;
  }
  return at === riffEnd && dropped ? { kept, orientation } : null;
}

/** WebP: drops the EXIF and XMP chunks (a turned photo keeps a new orientation-only EXIF), fixes flags and size. */
function stripWebp(b: Uint8Array): ArrayBuffer | null {
  const v = view(b);
  const riffEnd = 8 + v.getUint32(4, true);
  if (tag(b, 12) !== "VP8X" || v.getUint32(16, true) !== 10 || riffEnd > b.length) return null;
  const vp8x = b.slice(12, 30);
  const flags = vp8x[8] ?? 0;
  const walk = webpChunks(b, riffEnd);
  if (!walk) return null;
  const keep = turned(walk.orientation);
  // EXIF goes last, after the image data; its flag stays only when it is written back.
  if (keep)
    walk.kept.push(Uint8Array.of(0x45, 0x58, 0x49, 0x46, 26, 0, 0, 0), orientationExif(walk.orientation));
  vp8x[8] = flags & (keep ? ~0x04 : ~0x0c); // XMP 0x04, EXIF 0x08
  const out = join([b.slice(0, 12), vp8x, ...walk.kept, b.subarray(riffEnd)]);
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
