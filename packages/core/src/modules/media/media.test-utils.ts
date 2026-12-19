import { users } from "../../db/schema/index.js";
import { createTestDeps, type TestDeps } from "../../testing/index.js";

// Test-only: the first bytes of each allowed file type (enough for magic-byte sniffing).

export const bytes = (...parts: (string | number[])[]) =>
  new Uint8Array(parts.flatMap((p) => (typeof p === "string" ? [...p].map((c) => c.charCodeAt(0)) : p)));

/** An `ftyp` box: major brand, minor version, compatible brands. */
export const ftyp = (major: string, ...compatible: string[]) =>
  bytes([0, 0, 0, 16 + compatible.length * 4], "ftyp", major, [0, 0, 0, 0], ...compatible);

export const SAMPLES = {
  jpeg: bytes([0xff, 0xd8, 0xff, 0xe0, 0, 0x10], "JFIF"),
  png: bytes([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d], "IHDR"),
  webp: bytes("RIFF", [0x24, 0, 0, 0], "WEBPVP8 "),
  avif: ftyp("avif", "mif1", "miaf"),
  pdf: bytes("%PDF-1.7\n"),
};

/** A copy of `sample` padded with zeros to `size` bytes, as an ArrayBuffer. */
export function fileOf(sample: Uint8Array, size = sample.length): ArrayBuffer {
  const out = new Uint8Array(size);
  out.set(sample.subarray(0, size));
  return out.buffer;
}

export const USER = "01J00000000000000000000001";
export const OTHER = "01J00000000000000000000002";

/** Test deps with two people who may upload. */
export async function mediaTestDeps(): Promise<TestDeps> {
  const t = await createTestDeps();
  const createdAt = t.clock.now();
  await t.deps.db.insert(users).values([
    { id: USER, username: "one", displayName: "One", createdAt },
    { id: OTHER, username: "two", displayName: "Two", createdAt },
  ]);
  t.queries.length = 0;
  return t;
}

/** The last chunk of every PNG. */
export const PNG_END = bytes([0, 0, 0, 0], "IEND", [0xae, 0x42, 0x60, 0x82]);

/** A whole PNG that says 800×600: IHDR, one IDAT holding `fill` (so two files differ), IEND. */
export const wholePng = (fill: number) =>
  bytes(
    [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d],
    "IHDR",
    [0, 0, 3, 0x20, 0, 0, 2, 0x58, 8, 6, 0, 0, 0, 0, 0, 0, 0],
    [0, 0, 0, 10],
    "IDAT",
    [0x78, 0x9c, fill, ...new Array(11).fill(0)],
    [...PNG_END],
  ).buffer as ArrayBuffer;

/** Upload input that matches `body` as a PNG; the sent pixel size is wrong on purpose. */
export const pngInput = (body: ArrayBuffer, alt: { locale: "en"; alt: string }[] = []) => ({
  filename: "photo.png",
  mimeType: "image/png" as const,
  size: body.byteLength,
  width: 1,
  height: 1,
  alt,
});
