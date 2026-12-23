import { stat } from "node:fs/promises";
import { resolve } from "node:path";
import { CliError, loadProjectConfig } from "./config.js";
import type { Env } from "./env.js";
import { importOnCloudflare } from "./import-cloudflare.js";
import { importFile, printLeftOut, readExport } from "./import-file.js";
import { copyMediaFiles } from "./media-files.js";
import type { OpenSite, Out } from "./site.js";
import { withSite } from "./tasks.js";
import type { Target } from "./wrangler.js";

/** `target`: which Cloudflare database and bucket to fill; none only checks the file. Not for a site on Node. */
export type ImportOptions = { file?: string; media?: string; target?: Target };

/** Copies what the folder has (nothing without one) and names every file that is still missing. */
async function importMedia(site: OpenSite, folder: string | undefined, out: Out): Promise<void> {
  const files = await copyMediaFiles(site.deps, folder);
  if (folder !== undefined) out(`Copied ${files.copied} media files.`);
  printLeftOut(files, out, "are missing");
  if (files.missing.length > 0) out("Put them in a folder and run: npx pagewell import --media <folder>");
}

/**
 * `pagewell import`: fills the empty site of this project from an export file, then copies its media files.
 * Everything is checked first; with a problem nothing is written. `--media` alone only adds missing files.
 */
export async function importCommand(
  dir: string,
  env: Env,
  out: Out,
  { file, media, target }: ImportOptions,
): Promise<number> {
  if (!file && !media) throw new CliError(2, "Name the export file: pagewell import <export.json>");
  const { config } = await loadProjectConfig(dir);
  const onNode = config.platform === "node";
  if (onNode && target)
    throw new CliError(2, `--${target} is for a site on Cloudflare; this project runs on "node".`);
  const folder = media && resolve(dir, media);
  if (folder && !(await stat(folder).catch(() => null))?.isDirectory())
    throw new CliError(1, `There is no folder ${folder}.`);
  const data = file && (await readExport(resolve(dir, file)));
  if (!onNode) return importOnCloudflare(dir, out, { data, folder, target });
  return withSite(dir, env, out, async (site) => {
    if (file && !(await importFile(site, data, out, "Imported"))) return 1;
    await importMedia(site, folder, out);
    return 0;
  });
}
