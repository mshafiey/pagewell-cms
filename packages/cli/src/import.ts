import { readFile, stat } from "node:fs/promises";
import { resolve } from "node:path";
import { importSite } from "@pagewell/core";
import { CliError, loadProjectConfig } from "./config.js";
import type { Env } from "./env.js";
import { copyMediaFiles } from "./media-files.js";
import type { OpenSite, Out } from "./site.js";
import { withSite } from "./tasks.js";

/** Far above any real site's texts; a larger file is something else. */
const MAX_EXPORT_BYTES = 50 * 1024 ** 2;
const MAX_PROBLEMS = 50;

export type ImportOptions = { file?: string; media?: string };

/** The parsed file, or an error that says what to do. */
async function readExport(path: string): Promise<unknown> {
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

/** True when the site was filled; false with every problem printed and nothing written. */
async function importFile(site: OpenSite, file: unknown, out: Out): Promise<boolean> {
  const result = await importSite(site.deps, file, site.plugins);
  if (!result.ok) {
    out(`Nothing was imported. The file has ${result.problems.length} problem(s):`);
    for (const problem of result.problems.slice(0, MAX_PROBLEMS)) out(`  - ${problem}`);
    const more = result.problems.length - MAX_PROBLEMS;
    if (more > 0) out(`  and ${more} more.`);
    return false;
  }
  const { posts, pages, items, media } = result.counts;
  out(`Imported ${posts} posts, ${pages} pages, ${items} app items and the list of ${media} media files.`);
  for (const note of result.notes) out(`  Note: ${note}`);
  return true;
}

/** Copies what the folder has (nothing without one) and names every file that is still missing. */
async function importMedia(site: OpenSite, folder: string | undefined, out: Out): Promise<void> {
  const { copied, missing, refused } = await copyMediaFiles(site.deps, folder);
  if (folder !== undefined) out(`Copied ${copied} media files.`);
  for (const file of refused) out(`  Not copied: ${file}`);
  if (missing.length === 0) return;
  out(`${missing.length} media files are missing:`);
  for (const key of missing) out(`  ${key}`);
  out("Put them in a folder and run: npx pagewell import --media <folder>");
}

/**
 * `pagewell import`: fills the empty site of this project from an export file, then copies its media files.
 * Everything is checked first; with a problem nothing is written. `--media` alone only adds missing files.
 */
export async function importCommand(
  dir: string,
  env: Env,
  out: Out,
  { file, media }: ImportOptions,
): Promise<number> {
  if (!file && !media) throw new CliError(2, "Name the export file: pagewell import <export.json>");
  const { config } = await loadProjectConfig(dir);
  if (config.platform !== "node") {
    throw new CliError(1, `import is for platform "node"; this project runs on "${config.platform}".`);
  }
  const folder = media && resolve(dir, media);
  if (folder && !(await stat(folder).catch(() => null))?.isDirectory())
    throw new CliError(1, `There is no folder ${folder}.`);
  const data = file && (await readExport(resolve(dir, file)));
  return withSite(dir, env, out, async (site) => {
    if (file && !(await importFile(site, data, out))) return 1;
    await importMedia(site, folder, out);
    return 0;
  });
}
