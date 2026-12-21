# 0055 Claim inbox entries and link their post drafts atomically

- Status: proposed
- Date: 2026-12-21

## Context

A plugin's MCP tool turns a form inbox entry (ADR 0050) into a post draft (ADR 0048), e.g. "make a draft
from this reader tip". With only `getInboxEntry` and `setInboxStatus`, the tool reads the status, makes
the draft and then sets the status. Two calls at once both read `new` and make two drafts, and the
plugin cannot keep the draft's id on the entry (`post_id` is written only by the admin route), so a person
does not see that the entry already has a draft and makes a second one.

## Options

1. Read, then write (today): racy, and no `post_id` from plugin code.
2. Let plugins write `post_id` with their own SQL: every plugin repeats the race and imports Drizzle.
3. Core gives plugins conditional writes: a claim that wins only once, and a draft helper built on it.

## Decision

Option 3, in `@pagewell/core/plugins` and the plugin SDK:

- `claimInboxEntry(deps, actor, form, id, { from, to })`: one `UPDATE … WHERE status = from`. It
  returns the entry when this call won and `null` when the entry no longer had `from`. Audited.
- `draftFromInboxEntry(deps, actor, form, id, { from, to, draft })`: claims first (`from` → `to`), so a
  second call at once gets `null` and makes no draft; then `createPostDraft(draft(data))` and keeps the
  post id with `UPDATE … WHERE post_id IS NULL`. A refused draft gives the entry back (`to` → `from`).
  `from` and `to` must differ, or the claim would not lock.
- The admin "Make a post draft" route keeps one draft per entry with the same `post_id IS NULL` write.
- The AI reaches these only through a plugin's own tool; it still makes drafts only.

## Consequences

- A draft made by the AI is linked to its entry; the inbox screen shows it, so nobody makes a second one.
- No plugin SQL for inbox state; races are tested in core once.
- A crash between the claim and the draft leaves the entry in `to` without a post; a person can set the
  status back on the inbox screen.
