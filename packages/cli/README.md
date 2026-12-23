# @pagewell/cli

The `pagewell` command for a Pagewell project (made by `create-pagewell`). It reads
`pagewell.config.ts` from the current folder and its settings from the environment and `.env`.

| Command                                   | What it does                                                                                                                  |
| ----------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `pagewell dev [--port n]`                 | The site, `/admin` and `/mcp` on `http://localhost:3000`; while there is no owner, prints a one-time setup link               |
| `pagewell start [--port n]`               | The site on a host, in production mode: applies pending migrations, then serves plain http behind your https proxy (ADR 0078) |
| `pagewell doctor [--json]`                | What a deploy needs: each setting is only `set` or `missing`, never a value; exit 1 while one is missing                      |
| `pagewell migrate`                        | Applies pending core and plugin migrations                                                                                    |
| `pagewell jobs run`                       | Runs the background jobs once, for a host that schedules them itself                                                          |
| `pagewell import [file] [--media folder]` | Fills a new, empty site from an export file and copies its media files (ADR 0082); on Cloudflare with `--remote` or `--local` |
| `pagewell setup-link`                     | A new one-time link (30 minutes) to make the owner account, while there is none                                               |
| `pagewell reset-owner [--username name]`  | The hosting reset: a one-time link (15 minutes) to set a new owner password; using it ends every session                      |

`--debug` shows the stack of an unexpected error. Exit codes: 0 done, 1 could not do it (the
message says why and what to run), 2 wrong use.

On Cloudflare, `setup-link` and `reset-owner` work from the project folder on your computer, through the project's
Wrangler: `--remote` is your live site (sign in with `npx wrangler login` first), `--local` the copy that `npm run dev`
serves. The link opens `PUBLIC_URL` of the Wrangler config, or `http://localhost:8787` with `--local`. Only the hash of
its token goes to the database, and `PAGEWELL_SECRET` is not needed.

`pagewell cloudflare-setup --secrets-file <path>` is a step of the GitHub workflow "go live" and refuses to run anywhere
else (ADR 0084). It finds the site's D1 database, R2 bucket, KV namespace and Turnstile widget by the name in
`wrangler.jsonc`, makes only what is missing, and fills in `wrangler.jsonc` for `wrangler deploy`. The file gets the
Worker's secrets; `PAGEWELL_SECRET` is in it only while the Worker has none. It reads `CLOUDFLARE_API_TOKEN` from the
environment and prints only the address of the site.

## Import a site

The file is a weekly backup: the background jobs of every site write one a week to its storage, as
`backups/weekly-<0 to 3>.json`. On a Node host that is in the data folder, on Cloudflare in the storage bucket. Take the
newest (`exportedAt` at its start); what changed after it was made is not in it. It holds messages and email addresses
of people: keep it private.

A new site on Node (platform `node`) without any content:

1. `npx pagewell setup-link`, open the link and make the owner account.
2. `npx pagewell import weekly-0.json --media <folder>`.

Accounts are never imported. What an author wrote stays theirs when the new site has an active account with the same
username or email before the import; all other work becomes the owner's. You invite people in the admin
under **Settings**, **People**.

Everything is checked first: with one problem nothing is written and all problems are listed. Ids, addresses, dates and
statuses stay; content of a plugin that is not in `pagewell.config.ts` is skipped with a note.

The file names the photos and PDFs but does not hold them. `<folder>` is a copy of them: the old site's data folder, or a
download of its storage bucket, with the `media/<year>/<month>/` folders or all files side by side. Missing files are
listed; `npx pagewell import --media <folder>` adds them later. Links (symlinks) inside the folder are not followed.

### A site on Cloudflare

The same command, from the project folder on your computer. The site is deployed (`npm run deploy`), has its owner
account and no content yet.

1. `npx pagewell import weekly-0.json --media <folder>` only checks: it lists the problems of the file and the files the
   folder does not have. Nothing is sent.
2. `npx pagewell import weekly-0.json --media <folder> --remote` fills the live site. It needs `npx wrangler login` first.

`--local` in place of `--remote` fills the copy on this computer (`npm run dev`), to try it first.

- **No owner account?** The import stops. Make it first with `npx pagewell setup-link --remote` (or `--local`).
- **Stopped with an error?** Run the same command again: texts and settings of a site with content are never changed. On
  the local database the content arrives as a whole or not at all. Wrangler promises the same for the live one, but this
  was not tried on a real account; the command looks at the site afterwards and says what it found.
- **The site has content already?** Then only media files can be missing: `npx pagewell import --media <folder> --remote`.
  It uploads every file of the library that is in the folder, one by one, and **replaces the ones the bucket has already**.
  Use a folder with only the missing files.
- The site is not reachable for a moment while the content is written. The search finds it later: the background job adds
  20 posts, pages or items every 5 minutes.
- D1's free plan writes 100,000 rows a day, and index entries count. A site with many thousands of posts needs the paid plan
  for that day.
- The bucket of an old site on Cloudflare is not read. This gets its export file:
  `npx wrangler r2 object get <bucket>/backups/weekly-0.json --file weekly-0.json --remote`.

## Settings

| Name                    | Required for a deploy | Default                                        |
| ----------------------- | --------------------- | ---------------------------------------------- |
| `PAGEWELL_SECRET`       | yes                   | local: made once, kept in the data folder      |
| `PUBLIC_URL`            | yes                   | `http://localhost:<port>`                      |
| `TURNSTILE_SITE_KEY`    | `start`               | none: the bot check on sign-in and forms       |
| `TURNSTILE_SECRET_KEY`  | `start`               | none                                           |
| `PAGEWELL_PROXY_HEADER` | `start`               | none: a header name, or `none` without a proxy |
| `HOST`                  | no                    | `start`: `127.0.0.1`                           |
| `PORT`                  | no                    | `3000`                                         |
| `PAGEWELL_DATA_DIR`     | no                    | `./data`                                       |

With `NODE_ENV=production`, commands use `PUBLIC_URL` for links and refuse to run while a required
setting is missing. `dev` always runs locally and `start` always in production.

Without `PAGEWELL_SECRET`, `dev` makes one and keeps it in `local-secret.key` in the data folder. The other
commands use that file, and refuse to run when there is none. Keep that file out of git, like the database: the owner's password works only with the same secret. Production never
reads it.

A local site without Turnstile keys sends the visitor forms with no bot check, so you can try them.

`start` reads its settings from the environment only, never from `.env`, and names what is missing. It
never prints a setup link, as its output ends up in the host's logs: run `pagewell setup-link` in a
terminal of the host, with the same settings (another data folder is a second, empty database).

`PAGEWELL_PROXY_HEADER` is the header your reverse proxy sets to the visitor's address, or `none` when
visitors connect directly. There is no default: behind a proxy without it, everybody shares one address,
and a stranger's wrong passwords lock the owner out. Use one proxy only; the header holds a bare IP address
without a port, and the last entry of a list counts.

`HOST` stays `127.0.0.1` when the proxy is on the same machine. Set `0.0.0.0` in a container or for a proxy
on another machine, and make sure that only the proxy can reach the port: whoever reaches it directly can
invent an address for each request.

A stop signal (`SIGTERM`, `SIGINT`) ends `dev` and `start`: open requests get 5 seconds, then the database
is closed. Exit code 1 means that it did not close cleanly.

## Config

```ts
import { defineConfig } from "@pagewell/cli";

export default defineConfig({ platform: "node", plugins: [] });
```

Node runs the `.ts` file by stripping its types (Node 22.18+). The command checks it with Zod.
