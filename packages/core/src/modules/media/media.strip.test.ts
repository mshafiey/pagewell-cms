import { describe, expect, it } from "vitest";
import { readPixelSize } from "./media.size.js";
import { stripMetadata } from "./media.strip.js";
import { bytes, PNG_END } from "./media.test-utils.js";

const be16 = (n: number) => [n >> 8, n & 0xff];
const le32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, n >>> 24];
const seg = (marker: number, ...data: (string | number[])[]) => {
  const body = bytes(...data);
  return [0xff, marker, ...be16(body.length + 2), ...body];
};
const has = (file: ArrayBuffer, text: string) =>
  new TextDecoder("latin1").decode(new Uint8Array(file)).includes(text);
const tail = (file: ArrayBuffer, n: number) => [...new Uint8Array(file).slice(-n)];

/** A little-endian Exif block with Orientation and a GPS pointer, like a phone writes. */
const exif = (orientation: number) =>
  seg(
    0xe1,
    "Exif",
    [0, 0],
    "II",
    [42, 0, 8, 0, 0, 0],
    [2, 0],
    [0x12, 1, 3, 0, 1, 0, 0, 0, orientation, 0, 0, 0],
    [0x25, 0x88, 4, 0, 1, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 0],
    "GPS 52N",
  );
const APP0 = seg(0xe0, "JFIF", [0, 1, 1, 0, 0, 1, 0, 1, 0, 0]);
const ICC = seg(0xe2, "ICC_PROFILE", [0, 1, 1]);
const SOF = seg(0xc0, [8, ...be16(480), ...be16(640), 3]);
const SCAN = [0xff, 0xda, 0, 4, 1, 2, 0xaa, 0xbb, 0xcc, 0xff, 0xd9];
const jpeg = (...segments: number[][]) => bytes([0xff, 0xd8], ...segments, SOF, SCAN).buffer as ArrayBuffer;

describe("stripMetadata: JPEG", () => {
  it("removes Exif with GPS, XMP, IPTC and comments, keeps ICC and the image data byte for byte", () => {
    const xmp = seg(0xe1, "http://ns.adobe.com/xap/1.0/", [0], "<x:xmpmeta/>");
    const iptc = seg(0xed, "Photoshop 3.0", [0]);
    const com = seg(0xfe, "my camera serial");
    const out = stripMetadata(jpeg(APP0, exif(1), xmp, ICC, iptc, com), "image/jpeg");
    expect(has(out, "GPS")).toBe(false);
    expect(has(out, "Exif")).toBe(false);
    expect(has(out, "xmpmeta")).toBe(false);
    expect(has(out, "Photoshop")).toBe(false);
    expect(has(out, "serial")).toBe(false);
    expect(has(out, "ICC_PROFILE")).toBe(true);
    expect(tail(out, SOF.length + SCAN.length)).toEqual([...SOF, ...SCAN]);
    expect(readPixelSize(out, "image/jpeg")).toEqual({ width: 640, height: 480 });
  });

  it("keeps a turned photo upright with a new Exif block holding only the orientation", () => {
    const out = new Uint8Array(stripMetadata(jpeg(APP0, exif(6)), "image/jpeg"));
    expect(has(out.buffer, "GPS")).toBe(false);
    const app1 = out.subarray(2 + APP0.length);
    expect([...app1.subarray(0, 4)]).toEqual([0xff, 0xe1, 0, 34]);
    expect([...app1.subarray(28, 30)]).toEqual([0, 6]);
  });

  it("returns the same buffer when there is nothing to remove", () => {
    const file = jpeg(APP0, ICC);
    expect(stripMetadata(file, "image/jpeg")).toBe(file);
  });

  it("returns a broken file unchanged: cut segment, broken Exif, no scan", () => {
    const cut = jpeg(APP0, exif(6)).slice(0, 30);
    expect(stripMetadata(cut, "image/jpeg")).toBe(cut);
    const badExif = jpeg(seg(0xe1, "Exif", [0, 0], "II", [42, 0, 0xff, 0xff, 0, 0]));
    expect(stripMetadata(badExif, "image/jpeg")).toBe(badExif);
    const noScan = bytes([0xff, 0xd8], exif(1)).buffer as ArrayBuffer;
    expect(stripMetadata(noScan, "image/jpeg")).toBe(noScan);
  });
});

const pngChunk = (type: string, data: number[]) => bytes([0, 0, 0, data.length], type, data, [1, 2, 3, 4]);
const PNG_SIG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const IHDR = pngChunk("IHDR", [0, 0, 1, 0, 0, 0, 0, 0x80, 8, 6, 0, 0, 0]);
const IDAT = pngChunk("IDAT", [9, 8, 7, 6]);
const png = (...chunks: Uint8Array[]) => bytes(PNG_SIG, ...chunks.map((c) => [...c])).buffer as ArrayBuffer;

describe("stripMetadata: PNG", () => {
  it("removes Exif, text and time chunks and keeps every other chunk byte for byte", () => {
    const iccp = pngChunk("iCCP", [1]);
    const file = png(
      IHDR,
      iccp,
      pngChunk("eXIf", [0x47]),
      pngChunk("tEXt", [0x41]),
      IDAT,
      pngChunk("tIME", [0]),
      pngChunk("iTXt", [0]),
      pngChunk("zTXt", [0]),
      PNG_END,
    );
    const out = stripMetadata(file, "image/png");
    expect([...new Uint8Array(out)]).toEqual([...new Uint8Array(png(IHDR, iccp, IDAT, PNG_END))]);
    expect(readPixelSize(out, "image/png")).toEqual({ width: 256, height: 128 });
  });

  it("returns a clean file as is, and a cut file unchanged", () => {
    const clean = png(IHDR, IDAT, PNG_END);
    expect(stripMetadata(clean, "image/png")).toBe(clean);
    const cut = png(IHDR, pngChunk("tEXt", [1, 2, 3]), IDAT).slice(0, 40);
    expect(stripMetadata(cut, "image/png")).toBe(cut);
  });
});

const webpChunk = (type: string, data: number[]) =>
  bytes(type, le32(data.length), data, data.length % 2 ? [0] : []);
const webp = (...chunks: Uint8Array[]) => {
  const body = bytes("WEBP", ...chunks.map((c) => [...c]));
  return bytes("RIFF", le32(body.length), [...body]).buffer as ArrayBuffer;
};
const VP8X = (flags: number) => webpChunk("VP8X", [flags, 0, 0, 0, 99, 0, 0, 49, 0, 0]);
const VP8 = webpChunk("VP8 ", [1, 2, 3, 4, 5]);

describe("stripMetadata: WebP", () => {
  it("removes EXIF and XMP, clears their flags, keeps ICC and fixes the RIFF size", () => {
    const icc = webpChunk("ICCP", [7, 7]);
    const file = webp(VP8X(0x2c), icc, VP8, webpChunk("EXIF", [0x47, 0x50, 0x53]), webpChunk("XMP ", [1, 2]));
    const out = stripMetadata(file, "image/webp");
    expect([...new Uint8Array(out)]).toEqual([...new Uint8Array(webp(VP8X(0x20), icc, VP8))]);
    expect(readPixelSize(out, "image/webp")).toEqual({ width: 100, height: 50 });
  });

  it("leaves a simple or broken WebP unchanged", () => {
    const simple = webp(VP8);
    expect(stripMetadata(simple, "image/webp")).toBe(simple);
    const cut = webp(VP8X(0x08), VP8, webpChunk("EXIF", [1, 2, 3, 4])).slice(0, 40);
    expect(stripMetadata(cut, "image/webp")).toBe(cut);
  });
});

it("leaves other types (AVIF, PDF) unchanged", () => {
  const file = new Uint8Array([1, 2, 3]).buffer;
  expect(stripMetadata(file, "image/avif")).toBe(file);
  expect(stripMetadata(file, "application/pdf")).toBe(file);
});
