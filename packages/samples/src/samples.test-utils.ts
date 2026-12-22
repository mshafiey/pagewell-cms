import { type Assets, memoryAssets } from "@pagewell/core/ports";
import { SAMPLES } from "./index.js";

// Test-only: the sample photos as tiny WebP stand-ins (the real files ship with a site, `Assets`).

const WEBP = new TextEncoder().encode("RIFF\x08\0\0\0WEBPVP8X");

/** Every photo file of every sample, in the three widths the sandbox reads. */
export const sampleFiles: Assets = memoryAssets(
  Object.fromEntries(
    Object.values(SAMPLES).flatMap((s) =>
      s.photos.flatMap((p) => ["", "-480", "-960"].map((w) => [`samples/${p.file}${w}.webp`, WEBP] as const)),
    ),
  ),
);
