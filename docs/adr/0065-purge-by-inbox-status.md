# 0065 Purge by inbox status

- Status: accepted
- Date: 2026-12-22

## Context

`purgeFormEntries` removes a form's entries by their arrival date (ADR 0030). With an inbox (ADR 0050) a
business wants "forget an enquiry 90 days after we closed it": counted from arrival, a long talk with a
buyer can disappear while it is still open, and a closed one stays too long or too short.

## Options

1. Read the time of the change from the audit log: no new column, but the purge then depends on how long
   the audit log is kept.
2. A core table with a row per entry: a second place to clean up for data that lives in the plugin's table.
3. An optional `status_at TEXT` column in the plugin's table that core fills.

## Decision

Option 3, found at the start like `post_id`:

- With the column, every status change through core (the inbox screen, `setInboxStatus`,
  `claimInboxEntry`, `draftFromInboxEntry`) writes the time. Setting the same status again changes nothing.
- `purgeFormEntries(deps, form, days, { status })` removes only entries that have had that status for
  `days`, and their photos. Without `status` it works as before.
- An entry without a time (it got its status before the column came) counts from its arrival,
  as before. The migration that adds the column can fill it for the entries already there.
- A purge by status on a table without the column, or for an unknown status, throws: a purge that quietly
  does nothing would keep personal data.

## Consequences

- A plugin that already has an inbox adds the column with one new migration; nothing changes until then.
- A plugin's own `UPDATE` of a status does not write the time; the helpers do.
- A post draft that is refused puts its entry back, which counts as a status change.
- With photos, the purge deletes exactly the rows it read, so an entry opened again meanwhile is never left
  without its photos.
- Open entries are not removed by a purge by status. A plugin that also wants an upper limit runs a second
  purge without `status`.
- The AI needs nothing new: purges are background jobs, and inbox entries stay for people only.
