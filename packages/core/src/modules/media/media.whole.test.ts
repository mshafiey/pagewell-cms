import { describe, expect, it } from "vitest";
import { bytes } from "./media.test-utils.js";
import { isWholeFile } from "./media.whole.js";

const buf = (b: Uint8Array) => b.buffer as ArrayBuffer;
const half = (b: Uint8Array) => buf(b.slice(0, Math.floor(b.length / 2)));

const png = bytes(
  [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
  "IHDR",
  new Array(17).fill(1),
  [0, 0, 0, 12],
  "IDAT",
  [0x78, 0x9c, ...new Array(14).fill(2)],
  [0, 0, 0, 0],
  "IEND",
  [0xae, 0x42, 0x60, 0x82],
);
const jpeg = bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10], "JFIF", new Array(40).fill(3), [0xff, 0xd9]);
/** RIFF length = file length − 8. */
const webp = (extra = 0) => bytes("RIFF", [36 + extra, 0, 0, 0], "WEBPVP8 ", new Array(28).fill(4));

describe("isWholeFile", () => {
  it("accepts whole PNG, JPEG and WebP files", () => {
    expect(isWholeFile(buf(png), "image/png")).toBe(true);
    expect(isWholeFile(buf(jpeg), "image/jpeg")).toBe(true);
    expect(isWholeFile(buf(webp()), "image/webp")).toBe(true);
  });

  it("refuses the first half of each", () => {
    expect(isWholeFile(half(png), "image/png")).toBe(false);
    expect(isWholeFile(half(jpeg), "image/jpeg")).toBe(false);
    expect(isWholeFile(half(webp()), "image/webp")).toBe(false);
  });

  it("refuses a WebP whose header says more bytes than the file has, and a header alone", () => {
    expect(isWholeFile(buf(webp(1)), "image/webp")).toBe(false);
    expect(isWholeFile(buf(webp().slice(0, 8)), "image/webp")).toBe(false);
  });

  it("an end mark deep inside a cut file does not count, nor a RIFF length far below the file", () => {
    const filler = new Array(100).fill(5);
    expect(isWholeFile(buf(bytes([...jpeg], filler)), "image/jpeg")).toBe(false);
    expect(isWholeFile(buf(bytes([...png], filler)), "image/png")).toBe(false);
    expect(isWholeFile(buf(bytes([...webp()], filler)), "image/webp")).toBe(false);
  });

  it("a PNG with no image data is refused, and a wrong chunk length does not throw", () => {
    const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    const end = bytes([0, 0, 0, 0], "IEND", [0xae, 0x42, 0x60, 0x82]);
    // A real broken file: signature, IHDR 64×64, IEND.
    const noData = Uint8Array.from(
      atob("iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAIAAAAlC+aJAAAAAElFTkSuQmCC"),
      (c) => c.charCodeAt(0),
    );
    expect(noData.length).toBe(45);
    expect(isWholeFile(buf(noData), "image/png")).toBe(false);
    const farLength = bytes(sig, [0xff, 0xff, 0xff, 0xf0], "IHDR", new Array(17).fill(1), [...end]);
    expect(isWholeFile(buf(farLength), "image/png")).toBe(false);
    expect(isWholeFile(buf(bytes(sig, [...end])), "image/png")).toBe(false);
  });

  it("accepts a few bytes after the end mark, and types without a check", () => {
    expect(isWholeFile(buf(bytes([...jpeg], [0, 0, 0])), "image/jpeg")).toBe(true);
    expect(isWholeFile(buf(bytes("%PDF-1.7\n")), "application/pdf")).toBe(true);
  });

  it("a PNG whose IDAT chunks hold no pixel data is refused", () => {
    // A real broken file: IHDR 8×8, one IDAT of length 0, IEND.
    const emptyIdat = Uint8Array.from(
      atob("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAAAElEQVQ1rwYeAAAAAElFTkSuQmCC"),
      (c) => c.charCodeAt(0),
    );
    expect(isWholeFile(buf(emptyIdat), "image/png")).toBe(false);
    const head = bytes(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
      "IHDR",
      new Array(17).fill(1),
    );
    const end = bytes([0, 0, 0, 0], "IEND", [0xae, 0x42, 0x60, 0x82]);
    const idat = (n: number) =>
      bytes([0, 0, 0, n], "IDAT", [0x78, 0x9c, ...new Array(n + 4).fill(2)].slice(0, n + 4));
    expect(isWholeFile(buf(bytes([...head], [...idat(1)], [...end])), "image/png")).toBe(false);
    // Small chunks count together.
    expect(isWholeFile(buf(bytes([...head], [...idat(5)], [...idat(5)], [...end])), "image/png")).toBe(true);
    // An IDAT length that points past the file is not image data.
    const lying = bytes([...head], [0, 0, 0xff, 0xff], "IDAT", [2, 2], [...end]);
    expect(isWholeFile(buf(lying), "image/png")).toBe(false);
  });

  it("PNG image data that does not start with a zlib header is refused", () => {
    // A real broken file: IHDR 8×8, one IDAT of 12 zero bytes, IEND.
    const zeros = Uint8Array.from(
      atob("iVBORw0KGgoAAAANSUhEUgAAAAgAAAAICAIAAABLbSncAAAADElEQVQAAAAAAAAAAAAAAABKvOYPAAAAAElFTkSuQmCC"),
      (c) => c.charCodeAt(0),
    );
    expect(isWholeFile(buf(zeros), "image/png")).toBe(false);
    const head = bytes(
      [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
      "IHDR",
      new Array(17).fill(1),
    );
    const end = bytes([0, 0, 0, 0], "IEND", [0xae, 0x42, 0x60, 0x82]);
    const withData = (data: number[]) =>
      buf(bytes([...head], [0, 0, 0, data.length], "IDAT", data, [0, 0, 0, 0], [...end]));
    const rest = new Array(10).fill(7);
    // The four usual first bytes of a zlib stream, and a header split over two chunks.
    for (const flg of [0x01, 0x5e, 0x9c, 0xda]) {
      expect(isWholeFile(withData([0x78, flg, ...rest]), "image/png"), `78 ${flg}`).toBe(true);
    }
    const split = bytes(
      [...head],
      [0, 0, 0, 1],
      "IDAT",
      [0x78],
      [0, 0, 0, 0],
      [0, 0, 0, 11],
      "IDAT",
      [0x9c, ...rest],
      [0, 0, 0, 0],
      [...end],
    );
    expect(isWholeFile(buf(split), "image/png")).toBe(true);
    // A wrong method, and a wrong check value.
    expect(isWholeFile(withData([0x79, 0x9c, ...rest]), "image/png")).toBe(false);
    expect(isWholeFile(withData([0x78, 0x9d, ...rest]), "image/png")).toBe(false);
    // A window size PNG does not allow, and a preset dictionary.
    expect(isWholeFile(withData([0x88, 0x1c, ...rest]), "image/png")).toBe(false);
    expect(isWholeFile(withData([0x78, 0x20, ...rest]), "image/png")).toBe(false);
  });

  describe("a JPEG with other bytes after its end", () => {
    const tail = new Array(100).fill(0x5a);
    const app = (data: number[]) => [0xff, 0xe1, 0, data.length + 2, ...data];
    // SOI, an APP1 with a thumbnail's end mark inside, SOS, scan data with a stuffed FF and a restart mark, EOI.
    const scan = [0xff, 0xda, 0, 4, 1, 2, 9, 9, 0xff, 0x00, 9, 0xff, 0xd0, 9, 9];
    const whole = [0xff, 0xd8, ...app([7, 0xff, 0xd9, 7]), ...scan, 0xff, 0xd9];

    it("is whole: saved with 100 more bytes", () => {
      expect(isWholeFile(buf(bytes(whole, tail)), "image/jpeg")).toBe(true);
    });

    it("cut in the scan data, or in a segment after a thumbnail, is refused", () => {
      expect(isWholeFile(buf(bytes(whole.slice(0, -4), tail)), "image/jpeg")).toBe(false);
      expect(
        isWholeFile(buf(bytes([0xff, 0xd8, ...app([7, 0xff, 0xd9, 7]).slice(0, 7), ...tail])), "image/jpeg"),
      ).toBe(false);
    });

    it("a segment length past the file, or of 0, does not throw", () => {
      expect(isWholeFile(buf(bytes([0xff, 0xd8, 0xff, 0xe1, 0xff, 0xff, 1, 2], tail)), "image/jpeg")).toBe(
        false,
      );
      expect(isWholeFile(buf(bytes([0xff, 0xd8, 0xff, 0xe1, 0, 0], tail)), "image/jpeg")).toBe(false);
      expect(isWholeFile(buf(bytes([0xff, 0xd8, 0xff], tail)), "image/jpeg")).toBe(false);
    });
  });
});
