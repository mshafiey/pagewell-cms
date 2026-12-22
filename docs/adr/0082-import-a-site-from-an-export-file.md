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
- An import is one large batch, so it runs on a computer or a Node host only.

### Cloudflare, later

Not built. A Worker request has too little CPU time and too few queries for a whole site, so the work stays on the
owner's computer:

1. `pagewell import` fills a local database, with all the checks above.
2. A new `--remote` step writes the content tables of that database as an SQL file, starting with a statement that fails
   unless the remote site is empty, and applies it with `wrangler d1 execute --remote --file`. The owner id in it is the
   one of the remote site. How D1 undoes a file that fails halfway is to be tried before this is built.
3. The media files go to the bucket with `wrangler r2 object put`, one by one, after the same check.
4. The search index is built by the frequent job, which starts by itself when its state is missing.
