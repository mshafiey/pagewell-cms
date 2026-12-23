import { randomUUID } from "node:crypto";
import { writeFile } from "node:fs/promises";
import { join } from "node:path";
import { SETTINGS_CACHE_KEY, SITE_IS_EMPTY } from "@pagewell/core";
import { media, userRoles, users } from "@pagewell/core/db";
import type { Storage } from "@pagewell/core/ports";
import { CliError } from "./config.js";
import { importFile, printLeftOut } from "./import-file.js";
import { importStatements, literal } from "./import-sql.js";
import { type MediaRow, putMediaFiles } from "./media-files.js";
import type { OpenSite, Out } from "./site.js";
import { withSite } from "./tasks.js";
import { withTempFolder } from "./temp-folder.js";
import { projectWrangler, type Target, type Wrangler } from "./wrangler.js";

/** `data`: the parsed export file. `folder`: its media files. Without a `target` nothing is written anywhere. */
type Options = { data?: unknown; folder?: string | undefined; target?: Target | undefined };
type Account = { id: string; username: string; email: string | null; createdAt: string; owner: 0 | 1 };

type State = { done: number; empty: number };

/**
 * Fills a throwaway site on this computer from the file, with all the checks of an import. It has the accounts of the
 * real site, so every row already names the right author. False when the file has a problem.
 */
function withFilledSite(
  dir: string,
  out: Out,
  data: unknown,
  accounts: readonly Account[],
  task: (site: OpenSite, folder: string) => Promise<void>,
): Promise<boolean> {
  return withTempFolder((folder) => {
    const env = { PAGEWELL_DATA_DIR: folder, PAGEWELL_SECRET: randomUUID() + randomUUID() };
    return withSite(dir, env, out, async (site) => {
      for (const { owner, ...account } of accounts) {
        await site.deps.db.insert(users).values({ ...account, displayName: account.username });
        if (owner) await site.deps.db.insert(userRoles).values({ userId: account.id, roleId: "owner" });
      }
      if (!(await importFile(site, data, out, "The file is fine:"))) return false;
      await task(site, folder);
      return true;
    });
  });
}

/** Without `--local` or `--remote`: checks the file and the folder, and says what the import would do. */
async function checkOnly(dir: string, out: Out, { data, folder }: Options): Promise<number> {
  if (data === undefined)
    throw new CliError(2, "Add --remote (your Cloudflare site) or --local (the copy on this computer).");
  const owner: Account = { id: randomUUID(), username: "owner", email: null, createdAt: "", owner: 1 };
  const fine = await withFilledSite(dir, out, data, [owner], async ({ deps }) => {
    if (folder === undefined) return;
    const files = await putMediaFiles(await deps.db.select().from(media), folder, async () => {});
    out(`The folder has ${files.copied} of its media files.`);
    printLeftOut(files, out, "are not in it");
  });
  if (!fine) return 1;
  out("This was only a check: nothing was sent or changed. Accounts of the site were not looked at.");
  out(
    "With --remote the import writes all of it into the empty D1 database of your Cloudflare site, replaces its",
  );
  out(
    "settings, and uploads the media files to its R2 bucket. --local does the same with the copy on this computer.",
  );
  return 0;
}

/** The active accounts of the site, after a check that it is empty and has an owner. */
async function accountsOf(wrangler: Wrangler): Promise<Account[]> {
  const [state] = await wrangler.query<{ empty: number }>(`SELECT ${SITE_IS_EMPTY} AS empty`);
  if (state?.empty !== 1)
    throw new CliError(1, "This site has content already. An import needs a new, empty site.");
  const accounts = await wrangler.query<Account>(
    `SELECT id, username, email, created_at AS createdAt, EXISTS (SELECT 1 FROM user_roles
     WHERE user_id = users.id AND role_id = 'owner') AS owner FROM users WHERE status = 'active'`,
  );
  if (!accounts.some((account) => account.owner))
    throw new CliError(
      1,
      `This site has no owner account yet. Make it first: npx pagewell setup-link --${wrangler.target}`,
    );
  return accounts;
}

/**
 * Applies the statements as one file: D1 writes all of it or nothing. The site itself says afterwards which one it was,
 * because an error can also be a lost connection after the work was done.
 */
async function applyFile(wrangler: Wrangler, site: OpenSite, folder: string): Promise<void> {
  const { statements, auditId } = await importStatements(site.deps.db);
  const path = join(folder, "import.sql");
  await writeFile(path, `${statements.join(";\n")};\n`, { mode: 0o600 });
  const failure = await wrangler.run("d1", "execute", "DB", "--yes", "--file", path).then(
    () => null,
    (error: Error) => error,
  );
  const [state] = await wrangler
    .query<State>(
      `SELECT EXISTS (SELECT 1 FROM audit_log WHERE id = ${literal(auditId)}) AS done, ${SITE_IS_EMPTY} AS empty`,
    )
    .catch(() => []);
  if (state?.done) return;
  throw new CliError(1, [failure?.message, nextStep(state)].filter(Boolean).join("\n"));
}

/** What to do after an import that is not on the site as a whole. */
function nextStep(state: State | undefined): string {
  if (!state)
    return "The site did not answer, so it is not known if the import arrived. Run the same command again: a site with content is never changed.";
  if (state.empty) return "Nothing was imported and the site is still empty. Run the same command again.";
  return "The site has content that is not this whole import. Look at it in the admin; to start again, use a new, empty database.";
}

/** The next request reads the new settings. Not fatal: the old copy ends by itself within an hour. */
async function forgetOldSettings(wrangler: Wrangler, out: Out): Promise<void> {
  try {
    await wrangler.run("kv", "key", "delete", SETTINGS_CACHE_KEY, "--binding", "KV");
  } catch {
    out("  Note: the admin may show the old settings for up to an hour.");
  }
}

/** Puts one file at a time in the bucket, with the headers the site gives an upload. */
async function bucketPut(wrangler: Wrangler, folder: string, out: Out): Promise<Storage["put"]> {
  // The object commands take a bucket name, not a binding.
  const bucket = (await wrangler.config()).r2_buckets.find(({ binding }) => binding === "MEDIA")?.bucket_name;
  if (!bucket) throw new CliError(1, "The Wrangler config has no R2 bucket with the binding MEDIA.");
  const path = join(folder, "file");
  return async (key, body, { contentType, cacheControl, contentDisposition }) => {
    await writeFile(path, new Uint8Array(body as ArrayBuffer), { mode: 0o600 });
    const headers = ["--content-type", contentType, "--cache-control", cacheControl as string];
    if (contentDisposition) headers.push("--content-disposition", contentDisposition);
    await wrangler.run("r2", "object", "put", `${bucket}/${key}`, "--file", path, ...headers);
    out(`  ${key}`);
  };
}

/** Uploads the media files of the site's library that the folder has, and names the others. */
async function uploadMedia(wrangler: Wrangler, folder: string | undefined, out: Out): Promise<void> {
  const rows = await wrangler.query<Omit<MediaRow, "variants"> & { variants: string }>(
    "SELECT key, filename, mime_type AS mimeType, size, variants FROM media",
  );
  const library = rows.map((row) => ({ ...row, variants: JSON.parse(row.variants) as MediaRow["variants"] }));
  if (folder !== undefined)
    out(
      "Uploading the media files. A file that the bucket has already is replaced by the one in the folder.",
    );
  const files =
    folder === undefined
      ? await putMediaFiles(library, undefined, async () => {})
      : await withTempFolder(async (temp) =>
          putMediaFiles(library, folder, await bucketPut(wrangler, temp, out)),
        );
  if (folder !== undefined) out(`Uploaded ${files.copied} media files.`);
  printLeftOut(files, out, "were not uploaded");
  if (files.missing.length > 0)
    out(`Put them in a folder and run: npx pagewell import --${wrangler.target} --media <folder>`);
}

/**
 * `pagewell import` for a site on Cloudflare (ADR 0082): all checks run on this computer, then Wrangler writes one SQL
 * file into D1 and the media files into R2. With `data` missing, only the media files.
 */
export async function importOnCloudflare(dir: string, out: Out, options: Options): Promise<number> {
  const { data, folder, target } = options;
  if (!target) return checkOnly(dir, out, options);
  const wrangler = projectWrangler(dir, target);
  if (data !== undefined) {
    const accounts = await accountsOf(wrangler);
    const apply = (site: OpenSite, temp: string) => applyFile(wrangler, site, temp);
    if (!(await withFilledSite(dir, out, data, accounts, apply))) return 1;
    out(`Imported into the ${target} database. The search finds it within the next hours.`);
    await forgetOldSettings(wrangler, out);
  }
  await uploadMedia(wrangler, folder, out);
  return 0;
}
