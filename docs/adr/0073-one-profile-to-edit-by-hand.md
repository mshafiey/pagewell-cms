# 0073 By hand, a person edits the waiting draft, else the live profile

- Status: accepted
- Date: 2026-12-22

## Context

The owner could only answer the AI's draft of Business and voice, not write the profile themselves. The API
could already save both (`PUT /api/admin/business` and `/draft`). Approve replaces the whole live profile
with the draft, so words written into the live profile while a draft waits are lost with one Approve. And
the AI lays its change over the draft, so it could replace words the owner had written there.

## Options

1. Edit the live profile at any time, and warn at Approve: two versions to keep apart in one's head.
2. Edit one profile: the draft while one waits, else the live one.
3. Merge the live words into the draft in the server on every save: more code in core, and a merge nobody saw.

## Decision

Option 2, on its own screen, `/admin/business/edit`.

- Before each save the screen reads the profile again. When it is not the one the form was filled from, nothing
  is saved: the form shows the newer words with the parts this person changed on top, and names the parts that
  both sides changed. Documents are laid on top one by one, by title. The person checks and saves again.
- A draft that arrives while the live profile is being saved is shown the same way: the live words are saved, and
  the form holds the draft with those words on top.
- A saved draft still waits for Approve; saving the live profile is used by the AI at once.
- `save_business_draft` takes `draftUpdatedAt`. While a draft waits, a call without the current one is refused
  and the AI reads the draft first, as `change_website` does with `seen`. A version of a draft that no longer
  waits is refused too: the AI reads the live profile first.
- The check is in the service (ADR 0007). Every write of the draft (save, edit, approve, discard) names the version
  it read, in the same statement: when another write came first, nothing is written.
- The inputs are drawn from a list of fields (`DataForm`), checked against the schemas by a test.

## Consequences

- Neither side replaces words of the other that it has not seen.
- The server lays a hand edit over the draft and never removes a document, so the screen refuses to remove or
  rename one in a draft and says so.
- Two people who save the live profile within the same moment: the last one wins, because the server does not
  compare the live version. The screen's own check leaves only the time of one request.
- `DataForm` can draw other data the same way.
