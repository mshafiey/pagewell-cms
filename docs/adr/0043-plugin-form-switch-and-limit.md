# 0043 A plugin form's own switch and hourly limit

- Status: proposed
- Date: 2026-12-20

## Context

A plugin's visitor form (ADR 0030) is open whenever the plugin is on, and every form allows the core
5 entries per sender an hour. A business plugin needs more control: a tip form the owner turns on
only when they are ready to read tips, and a lower limit for a form whose entries take long to read
(3 an hour). Without core support the plugin keeps a setting it cannot act on.

## Options

1. A callback `enabled: (settings) => boolean`: flexible, but core cannot check it at start, and a
   page that hides the form must call the same code with the same settings.
2. A declarative `enabledBy: "<boolean setting>"` and `perHour: n`: both checked at start.
3. The hourly limit through the `RateLimiter` port with a key per form: the port's rules are fixed
   numbers per rule, and on Cloudflare a rate-limit binding counts only over 10 or 60 seconds.

## Decision

Option 2.

- **Switch.** `enabledBy` names a field of the plugin's `settings` whose default is a boolean. The
  start fails for a missing schema, a missing field or another type. While the value is false the form
  answers like a path that does not exist (404) before the body is read (bad JSON or a body over the
  cap is a 404 too), the captcha is asked or a row is written. The same settings query that checks the plugin is on reads it: no extra query,
  and a change in the settings counts on the next request, with no restart.
- **Render helper.** `forms.public` returns a handle with `isOpen(pluginSettings)`; a public route or
  item page passes `call.settings(schema)` and leaves the form out when it is false.
- **Limit.** `perHour` is a whole number from 1 to `FORM_LIMIT_PER_HOUR` (5, the default); the start
  fails otherwise. It is counted as before, by the keyed IP hash in the form's own table, so each form
  has its own count and the count is exact across processes. The public rate limit (the port's
  `public` rule, per IP and minute) still runs first, so a plugin can only lower the limits, never raise them.
- ADR 0030's other rules stay: Zod fields, plain text only, this site's Origin, captcha, trap field,
  the IP never stored or logged.

## Consequences

- A business plugin closes its tip form by a setting and lowers its limit with two keys, no route code.
- A block template cannot read settings, so a block that shows a form still draws while the form is
  closed; the plugin shows the form from a route or an item page with `isOpen` until blocks get settings.
