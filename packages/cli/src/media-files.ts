import { readFile, realpath, stat } from "node:fs/promises";
import { basename, join } from "node:path";
import { AppError, checkMediaFile, type Deps, httpMetadataFor, mediaFileKeys } from "@pagewell/core";
import { media } from "@pagewell/core/db";
import type { Storage } from "@pagewell/core/ports";

/** The largest file a media library holds is 10 MB: anything larger in the folder is not one of its files. */
const MAX_FILE_BYTES = 10 * 1024 ** 2;

export type CopiedFiles = {
  copied: number;
  /** Keys the library names, with no file in storage and none in the folder. */
  missing: string[];
  /** Keys whose file is not the one the library describes, with the reason. */
  refused: string[];
};

async function storedKeys(storage: Storage): Promise<Set<string>> {
  const keys = new Set<string>();
  let cursor: string | undefined;
  do {
    const page = await storage.list("media/", cursor);
    for (const { key } of page.objects) keys.add(key);
    cursor = page.cursor;
  } while (cursor);
  return keys;
}

/**
 * Finds a media file in the folder: at its full address (`media/2026/01/<id>.webp`), below `media`, or by its name
 * alone, as single downloads end up. A path with a link in it, to a file or to a folder, is not followed: it could
 * lead to any file of this computer, which the site would then show to everybody.
 */
async function readFrom(folder: string, key: string): Promise<ArrayBuffer | null> {
  const root = await realpath(folder);
  for (const name of [key, key.replace(/^media\//, ""), basename(key)]) {
    const path = join(root, name);
    if ((await realpath(path).catch(() => null)) !== path) continue;
    const info = await stat(path);
    if (info.isFile() && info.size <= MAX_FILE_BYTES) return new Uint8Array(await readFile(path)).buffer;
  }
  return null;
}

/** Why these bytes are not that file, or null when they are. */
function reasonAgainst(...file: Parameters<typeof checkMediaFile>): string | null {
  try {
    checkMediaFile(...file);
    return null;
  } catch (error) {
    if (error instanceof AppError) return error.message;
    throw error;
  }
}

/** What the media library says about a file. */
export type MediaRow = Pick<typeof media.$inferSelect, "key" | "filename" | "mimeType" | "size" | "variants">;

/**
 * Gives `put` every file of `rows` that the folder has. The bytes must have the type the library says and, for the
 * original, the size. Without a folder every file is missing.
 */
export async function putMediaFiles(
  rows: readonly MediaRow[],
  folder: string | undefined,
  put: Storage["put"],
  stored: ReadonlySet<string> = new Set(),
): Promise<CopiedFiles> {
  const result: CopiedFiles = { copied: 0, missing: [], refused: [] };
  const wanted = rows.flatMap((row) => mediaFileKeys(row).map((key) => ({ key, row })));
  for (const { key, row } of wanted.filter((file) => !stored.has(file.key))) {
    const body = folder === undefined ? null : await readFrom(folder, key);
    const reason = body && reasonAgainst(body, row.mimeType, key === row.key ? row.size : undefined);
    if (!body) result.missing.push(key);
    else if (reason) result.refused.push(`${key}: ${reason}`);
    else {
      await put(key, body, httpMetadataFor(row.mimeType, row.filename));
      result.copied++;
    }
  }
  return result;
}

/**
 * Copies the files of the media library that storage does not have yet: the second step of an import (an export
 * names the files, it does not hold them). Without a folder it only names what is missing. Safe to run again, for
 * example with more files.
 */
export async function copyMediaFiles(
  { db, storage }: Pick<Deps, "db" | "storage">,
  folder?: string,
): Promise<CopiedFiles> {
  const rows = await db.select().from(media);
  return putMediaFiles(rows, folder, storage.put.bind(storage), await storedKeys(storage));
}
