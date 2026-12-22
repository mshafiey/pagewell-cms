# 0050 Plugin form inboxes

- Status: proposed
- Date: 2026-12-20

## Context

Visitor forms of plugins store entries in the plugin's own table (ADR 0030). A business needs to work
through them: a news desk marks reader tips as used or dismissed and turns one into a post draft, a
gallery answers enquiries and closes them. Today each plugin would write SQL against its table (and
import `drizzle-orm`) and its own admin screen, and schema screens list content types only (ADR 0036).

## Options

1. Each plugin writes its own routes, SQL and Angular screen: repeated work and repeated security risk.
2. Entries move into a core table: one schema for all, but a plugin loses its own columns and purge.
3. A core inbox on top of the plugin's table: a `status` column the plugin's migration creates, core
   routes and one admin screen drawn from field lists.

## Decision

Option 3: `inbox` on `forms.public`.

- `inbox: { label, permission, statuses, fields, post? }`. `statuses` are 2 to 8 words; a new entry
  gets the first (core writes it). `fields` come from `screenFields(schema)` and only these show.
- At start: the table has a `status TEXT` column (and `post_id TEXT` with `post`), the statuses are
  unique, `post.status` is one of them, the permission is known, the screen name `inbox` is taken.
- Core serves `GET /inbox/<form>/entries` (newest 100), `GET` and `PUT …/entries/:id` (`{ status }`,
  audited as `form_entry.status`) and, with `post`, `POST …/entries/:id/post`: `post.draft(data)` goes
  through `createPostDraft` (ADR 0048), the post id is kept and the status set. One post per entry.
- People only: the plugin must be on, the actor needs the inbox's permission, and an AI actor is refused
  even with it: entries are visitors' words and may hold personal data. The sender's hash never leaves.
- The Apps list sends each inbox only to people with its permission; the admin panel draws it at
  `/apps/<id>/inbox/<form>`: tabs per status, the entry's fields as text, status buttons and "Make a
  post draft".
- Plugin code gets `listInboxEntries` (filter by status), `getInboxEntry` and `setInboxStatus`.
- The AI gets no core tool for inboxes. A plugin may add its own MCP tool that shows only safe fields.

## Consequences

- A tips inbox or an enquiries inbox needs no plugin SQL and no admin code.
- Statuses live in the plugin's table, so the plugin's purge job and its own queries keep working.
- No paging past the newest 100 entries yet; a filter by status in the route is a later step.
  Update 2026-12-22: the route pages like the other admin lists (`status`, `limit` up to 50, `cursor`), and
  the screen loads one status at a time with "Show more". The tabs lost their numbers: they counted only the
  loaded entries, and a list never sends a total count.
