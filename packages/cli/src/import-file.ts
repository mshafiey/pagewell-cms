import { readFile, stat } from "node:fs/promises";
import { importSite } from "@pagewell/core";
import { CliError } from "./config.js";
import type { CopiedFiles } from "./media-files.js";
import type { OpenSite, Out } from "./site.js";

// What an import does the same way on every platform.

/** Far above any real site's texts; a larger file is something else. */
const MAX_EXPORT_BYTES = 50 * 1024 ** 2;
const MAX_PROBLEMS = 50;

/** The parsed file, or an error that says what to do. */
export async function readExport(path: string): Promise<unknown> {
  const info = await stat(path).catch(() => null);
  if (!info?.isFile()) throw new CliError(1, `There is no file ${path}.`);
  if (info.size > MAX_EXPORT_BYTES)
    throw new CliError(1, `${path} is larger than 50 MB: that is too large for an export file.`);
  try {
    return JSON.parse(await readFile(path, "utf8")) as unknown;
  } catch {
    throw new CliError(1, `${path} is not a whole JSON file. Copy the export file again.`);
  }
}

/** True when `site` was filled; false with every problem printed and nothing written. `done` starts the summary. */
export async function importFile(site: OpenSite, file: unknown, out: Out, done: string): Promise<boolean> {
  const result = await importSite(site.deps, file, site.plugins);
  if (!result.ok) {
    out(`Nothing was imported. The file has ${result.problems.length} problem(s):`);
    for (const problem of result.problems.slice(0, MAX_PROBLEMS)) out(`  - ${problem}`);
    const more = result.problems.length - MAX_PROBLEMS;
    if (more > 0) out(`  and ${more} more.`);
    return false;
  }
  const { posts, pages, items, media } = result.counts;
  out(`${done} ${posts} posts, ${pages} pages, ${items} app items and the list of ${media} media files.`);
  for (const note of result.notes) out(`  Note: ${note}`);
  return true;
}

/** Names every file that did not come along. `lacking` ends the line "3 media files …". */
export function printLeftOut({ missing, refused }: CopiedFiles, out: Out, lacking: string): void {
  for (const file of refused) out(`  Not copied: ${file}`);
  if (missing.length === 0) return;
  out(`${missing.length} media files ${lacking}:`);
  for (const key of missing) out(`  ${key}`);
}
