# 0030 Plugin visitor forms

- Status: proposed
- Date: 2026-12-20

## Context

ADR 0029 lists what a news site needs that the plugin contract does not cover. The first is a
public form (a tip form): visitor input, with every guard the core contact form has.

## Options

1. The plugin's handler stores the submission: flexible, but every plugin must rebuild the hourly
   limit and could store the IP or forget the trap field.
2. Core stores it in the plugin's own table with a fixed set of columns: the plugin only declares
   the schema, the size cap and the table.

## Decision

**Public forms (option 2).** `ctx.forms.public({ name, fields, table, maxBytes })`:

- Served at `POST /api/public/plugins/<id>/forms/<name>`, the only other POST of the public API.
  The body is `{ fields, captchaToken, website? }`; `fields` is checked by the plugin's schema.
- The same guards as the core contact form, from the same code: the public rate limit, the body
  cap (`maxBytes`, 256 B to 16 KiB, default 4 KiB), this site's Origin only, a solved captcha,
  the hidden `website` trap (looks like success, stores nothing), and at most 5 entries per sender
  per hour, counted by the same keyed IP hash (`senderHash`). The IP itself is never stored.
- `table` is a `<prefix>_*` table one of the plugin's migrations creates, with at least `id`,
  `data` (the parsed fields as JSON), `ip_hash` and `created_at`. The registry refuses another
  name at start. `forms.public` returns a handle; `listFormEntries(deps, handle)` reads the newest
  entries (at most 100), parsed again with the schema, for the plugin's admin routes and tools.
- An off plugin's forms are a 404. Fields are plain text: no HTML is stored or rendered (ADR 0009).
- Photos with a form are deferred: they need the media upload rules (type sniffing, metadata
  removal, size caps) for visitors, who have no upload link. A later step adds them.

## Consequences

- A business plugin gets a safe visitor form in one call; the editor reads entries through its
  own admin routes. `purgeFormEntries(deps, handle, days)` removes old entries; a plugin calls it
  from a weekly job (ADR 0033).
