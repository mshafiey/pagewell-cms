import { readFile } from "node:fs/promises";
import { join } from "node:path";
import type { Assets } from "@pagewell/core/ports";

// Relative paths of plain names only: no `..`, no hidden files, no absolute or Windows paths.
const ASSET_PATH = /^(?:[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)*\/)*[a-z0-9][a-z0-9_-]*(?:\.[a-z0-9]+)+$/i;

async function readFrom(root: string, path: string): Promise<ArrayBuffer | null> {
  try {
    const bytes = await readFile(join(root, ...path.split("/")));
    return bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer;
  } catch {
    return null;
  }
}

/**
 * Files shipped with the site (sample photos, page scripts, fonts, icon), read from one folder or
 * from several: the first folder that has the file wins.
 */
export function diskAssets(roots: string | readonly string[]): Assets {
  const folders = [roots].flat();
  return {
    async read(path) {
      if (!ASSET_PATH.test(path)) return null;
      for (const folder of folders) {
        const file = await readFrom(folder, path);
        if (file) return file;
      }
      return null;
    },
  };
}
