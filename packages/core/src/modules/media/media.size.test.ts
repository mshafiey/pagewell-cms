import { describe, expect, it } from "vitest";
import { readPixelSize } from "./media.size.js";
import { bytes, fileOf, SAMPLES } from "./media.test-utils.js";

const be16 = (n: number) => [n >> 8, n & 0xff];
const be32 = (n: number) => [0, 0, ...be16(n)];
const le16 = (n: number) => [n & 0xff, n >> 8];
const le24 = (n: number) => [...le16(n & 0xffff), n >> 16];
const buf = (b: Uint8Array) => fileOf(b);

const png = (w: number, h: number) =>
  bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d], "IHDR", be32(w), be32(h), [8, 6]);
const sof = (marker: number, w: number, h: number) => [0xff, marker, 0, 0x11, 8, ...be16(h), ...be16(w), 3];
const jpeg = (...segments: number[][]) =>
  bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10], "JFIF", new Array(10).fill(0), ...segments, new Array(12).fill(0));
const webp = (kind: string, data: number[]) =>
  bytes("RIFF", [0x40, 0, 0, 0], "WEBP", kind, [data.length, 0, 0, 0], data, new Array(12).fill(0));

describe("readPixelSize", () => {
  it("PNG: reads IHDR", () => {
    expect(readPixelSize(buf(png(800, 600)), "image/png")).toEqual({ width: 800, height: 600 });
  });

  it("JPEG: reads the first frame header, baseline or progressive, after other segments", () => {
    expect(readPixelSize(buf(jpeg(sof(0xc0, 1200, 630))), "image/jpeg")).toEqual({
      width: 1200,
      height: 630,
    });
    const dht = [0xff, 0xc4, 0, 4, 9, 9]; // a table segment is not a frame
    const fill = [0xff]; // a fill byte before a marker
    expect(readPixelSize(buf(jpeg(dht, fill, sof(0xc2, 640, 480))), "image/jpeg")).toEqual({
      width: 640,
      height: 480,
    });
  });

  it("JPEG: null when the pixel data starts with no frame header, or the file is cut", () => {
    expect(readPixelSize(buf(jpeg([0xff, 0xda, 0, 4, 0, 0])), "image/jpeg")).toBeNull();
    expect(readPixelSize(buf(jpeg(sof(0xc0, 10, 10)).subarray(0, 24)), "image/jpeg")).toBeNull();
  });

  it("JPEG: gives up on a file of fill bytes", () => {
    const fill = new Uint8Array(100_000).fill(0xff);
    fill.set([0xff, 0xd8]);
    expect(readPixelSize(fill.buffer, "image/jpeg")).toBeNull();
  });

  it("WebP: reads lossy, lossless and extended headers", () => {
    const lossy = webp("VP8 ", [0, 0, 0, 0x9d, 0x01, 0x2a, ...le16(320), ...le16(200)]);
    expect(readPixelSize(buf(lossy), "image/webp")).toEqual({ width: 320, height: 200 });
    const bits = (500 - 1) | ((300 - 1) << 14);
    const lossless = webp("VP8L", [0x2f, ...le16(bits & 0xffff), ...le16(bits >>> 16)]);
    expect(readPixelSize(buf(lossless), "image/webp")).toEqual({ width: 500, height: 300 });
    const extended = webp("VP8X", [0, 0, 0, 0, ...le24(4000 - 1), ...le24(3000 - 1)]);
    expect(readPixelSize(buf(extended), "image/webp")).toEqual({ width: 4000, height: 3000 });
  });

  it("null for a header it cannot read, a zero size, AVIF and PDF", () => {
    expect(readPixelSize(fileOf(SAMPLES.png, 200), "image/png")).toBeNull();
    expect(readPixelSize(fileOf(SAMPLES.jpeg, 200), "image/jpeg")).toBeNull();
    expect(readPixelSize(fileOf(SAMPLES.webp, 200), "image/webp")).toBeNull();
    expect(readPixelSize(fileOf(SAMPLES.webp), "image/webp")).toBeNull();
    expect(readPixelSize(fileOf(SAMPLES.avif, 200), "image/avif")).toBeNull();
    expect(readPixelSize(fileOf(SAMPLES.pdf, 200), "application/pdf")).toBeNull();
  });
});
