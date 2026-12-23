# 0082 Fill an empty site from an export file

- Status: accepted
- Date: 2026-12-22

## Context

The weekly backup writes a whole site into one JSON file (`pagewell-export`), and the admin API gives the same rows in three
parts (`GET /api/admin/export`), but only a test helper could read them. An owner needs the way back: to restore a backup or to move to another host. The file
may come from anywhere, so it is untrusted input. It names the media files and does not hold them.

## Options

1. Replay the file through the services (`createPost`, `publishItem`, …): their checks, but new ids and dates, a
   publish event for every post, and no all-or-nothing.
2. Write the rows as they are: fast, but the database accepts what the services would refuse.
3. Write the rows in one batch after a check of the whole file with the schemas the services use.

## Decision

Option 3: `importSite` in core, next to the export. `pagewell import` calls it and then copies the media files.

- **Only an empty site.** No content, theme, business profile, message or open preview, checked again inside the batch. It
  needs its owner account first. The settings of the new site are replaced.
- **Checked first, all or nothing.** Every row by a strict schema of its table (`EXPORT_ROW_SCHEMAS`), then ids,
  references, addresses, redirect loops, sections, lists, the theme check, and the data of plugins by their own schemas.
  One problem stops the import; the answer lists all of them, each with the name of its page or post.
- **An unknown table, column, setting or kind of section is a problem**, never dropped in silence. A section field
  this version no longer has is left out with a note. A link to something deleted passes: a live site may hold one too.
- **Limits.** The file is at most 50 MB, with at most 100,000 rows in one table. Messages never print a control character
  of the file.
- **Ids, addresses, dates and statuses stay.** A scheduled post goes live at its time. Contact messages and newsletter
  sign-ups come along: a restored backup without them would lose them.
- **Accounts never come from the file**, nor passwords, sessions, tokens or secrets: a file could bring in a stranger as
  owner. `users` is read only to find an author's account here with the same username or email. Such an author keeps
  the work and the name under it; all other work becomes the oldest active owner's.
- **Plugins:** the data of a plugin that is not installed is skipped with a note (items, post fields, settings, sections).
  To bring it, install the plugin first and import into a new empty site.
- **Built again, not imported:** the search index, the settings cache and the page cache version. Older versions, AI
  proposals and notes, preview links and the webhook are not in an export.
- **Media files are a second step** that can run again. Only keys in the media library are read, from a folder; each key has
  the form core makes and no symlink is followed, so nothing outside the folder is read. The bytes must have the type and, for the original, the size the
  library says. What is missing is listed.
- **No actor.** Whoever runs the host runs the import, as with `reset-owner`. No route and no MCP tool calls it.

## Consequences

- A backup is proven: a test exports, imports and exports again, and the content is equal.
- An export made by a newer version may be refused by an older one: update first.
- A new table of an export needs a row schema; the types and the test fail until it has one.
- An import is one large batch, so it runs on a computer or a Node host only, also for a site on Cloudflare.

### Cloudflare

A Worker request has too little CPU time and too few queries for a whole site, so the work stays on the owner's computer.
`pagewell import` checks the file and writes nothing; `--remote` fills the live site, `--local` the database of
`wrangler dev`, both the same way:

1. Read from the site that it is empty, and its active accounts (id, username, email).
2. `importSite` fills a throwaway database that has these accounts: every check and the authors as above, no second import.
3. Write its rows as one SQL file and apply it with `wrangler d1 execute --file`. The first statement fails unless the
   site is empty; the last one is the audit row. The command then looks for that row: after an error or a lost connection
   the site itself says if the import arrived.
4. Remove the cached settings, and upload the media files with `wrangler r2 object put` after the same checks as on Node.

The throwaway database and the SQL file hold messages and email addresses. They are in a private temporary folder and
removed at the end, also after Ctrl-C. Wrangler is the one of the project, started without a shell.

What was tried with Wrangler 4.176 on its local D1:

- **A file that fails halfway leaves nothing, on the local database.** There the whole file is one batch. For a remote
  database Wrangler promises the same ("your DB will return to its original state"); this was not tried on a real
  account, so the command does not rely on it and looks at the site afterwards.
- **Wrangler keeps a log file of all it prints**, so also of the accounts it reads. The command turns that log off.
- **A statement has at most 100,000 bytes** (`SQLITE_TOOBIG`), and a post can be longer. A long text is written in parts:
  an `INSERT`, then `UPDATE`s that add to it. D1 documents 2 MB as the most for a row; a larger one is refused before
  anything is sent.
- **Quoting is not enough.** Wrangler removes `BEGIN TRANSACTION;` and `COMMIT;` from a file, also inside a quoted text. So
  every text is written as the hex of its bytes: nothing of the content is ever read as SQL. The file is twice as large.
- A file has no bound values, so their limit does not matter.
- `r2 bulk put` is faster but hidden and experimental, and Wrangler cannot list a bucket. Each file is one command, and a
  second run uploads the files of the folder again, over the ones in the bucket.

The search index is not sent: the frequent job starts by itself when its state is missing (20 posts, pages or items per
run). Tables that a plugin owns are not in an export, as on Node.

The import needs the site's owner account and stops without one: on Cloudflare, `pagewell setup-link --remote` (or
`--local`) makes it first.
