import type { Assets } from "../../ports/assets.js";
import { memoryAssets } from "../../ports/assets.js";
import type { Sample } from "./sample.js";
import { SAMPLES } from "./samples/index.js";

// Test-only: the sample photos as tiny WebP stand-ins (the real files ship with the admin).

const WEBP = new Uint8Array([
  ...new TextEncoder().encode("RIFF"),
  8,
  0,
  0,
  0,
  ...new TextEncoder().encode("WEBPVP8X"),
]);

/** Every photo file of every sample, in the three widths the sandbox reads. */
export const sampleFiles: Assets = memoryAssets(
  Object.fromEntries(
    Object.values(SAMPLES).flatMap((s) =>
      s.photos.flatMap((p) => ["", "-480", "-960"].map((w) => [`samples/${p.file}${w}.webp`, WEBP] as const)),
    ),
  ),
);

/** `ref → id` for every photo of a sample, for tests that build rows without loading the files. */
export const photoIds = (sample: Sample, newId: () => string) =>
  new Map(sample.photos.map((p) => [p.ref, newId()]));
