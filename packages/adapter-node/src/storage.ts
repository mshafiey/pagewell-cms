import { mkdir, readdir, readFile, rename, rm, stat, writeFile } from "node:fs/promises";
import { dirname, join, relative, sep } from "node:path";
import { isStorageKey } from "@pagewell/core";
import type { HttpMetadata, Storage } from "@pagewell/core/ports";

const META = ".meta.json";
const PAGE_SIZE = 1000;

/** The file of a key inside `root`. Only keys core writes are accepted, so no key can leave the folder. */
function fileOf(root: string, key: string): string {
  if (!isStorageKey(key)) throw new RangeError("not a storage key");
  return join(root, ...key.split("/"));
}

async function readMeta(file: string): Promise<HttpMetadata | undefined> {
  try {
    return JSON.parse(await readFile(file + META, "utf8")) as HttpMetadata;
  } catch {
    return undefined;
  }
}

/** Every key under `dir`, as `a/b/c` paths relative to `root`. */
async function keysUnder(root: string, dir: string): Promise<string[]> {
  let names: string[];
  try {
    names = await readdir(dir, { recursive: true });
  } catch {
    return [];
  }
  return names
    .filter((name) => !name.endsWith(META))
    .map((name) => relative(root, join(dir, name)).split(sep).join("/"))
    .filter(isStorageKey);
}

/**
 * `Storage` in a folder: one file per key, its HTTP headers next to it in `<file>.meta.json`.
 * A write goes to a temporary file first and is renamed, so a reader never sees half a file.
 */
export function diskStorage(root: string): Storage {
  return {
    async put(key, body, http) {
      const file = fileOf(root, key);
      await mkdir(dirname(file), { recursive: true });
      const bytes = new Uint8Array(
        body instanceof ArrayBuffer ? body : await new Response(body).arrayBuffer(),
      );
      const temp = `${file}.${process.pid}.tmp`;
      await writeFile(temp, bytes);
      await writeFile(file + META, JSON.stringify(http));
      await rename(temp, file);
    },
    async get(key) {
      const file = fileOf(root, key);
      try {
        const body = await readFile(file);
        const meta = await readMeta(file);
        return {
          body: body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength),
          contentType: meta?.contentType,
        };
      } catch {
        return null;
      }
    },
    async delete(keys) {
      for (const key of keys) {
        const file = fileOf(root, key);
        await rm(file, { force: true });
        await rm(file + META, { force: true });
      }
    },
    async list(prefix, cursor) {
      // Prefixes are folders here (`media/`, `backups/`); a key prefix inside a name filters below.
      const top = prefix.slice(0, prefix.lastIndexOf("/") + 1);
      if (top.split("/").some((part) => part === "." || part === "..")) return { objects: [] };
      const keys = (await keysUnder(root, join(root, top)))
        .filter((k) => k.startsWith(prefix) && (!cursor || k > cursor))
        .sort();
      const page = keys.slice(0, PAGE_SIZE);
      const objects = await Promise.all(
        page.map(async (key) => ({ key, uploaded: (await stat(fileOf(root, key))).mtime })),
      );
      const last = page.at(-1);
      return keys.length > PAGE_SIZE && last ? { objects, cursor: last } : { objects };
    },
  };
}
