import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Assets } from "@pagewell/core/ports";

// Relative paths of plain names only: no `..`, no hidden files, no absolute or Windows paths.
const ASSET_PATH = /^(?:[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)*\/)*[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)+$/i;

/** Files shipped with the site (sample photos, page scripts, fonts), read from a folder. */
export function diskAssets(root: string): Assets {
  return {
    async read(path) {
      if (!ASSET_PATH.test(path)) return null;
      try {
        const bytes = await readFile(join(root, ...path.split("/")));
        return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
      } catch {
        return null;
      }
    },
  };
}
