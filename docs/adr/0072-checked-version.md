# 0072 Only the version somebody saw goes live or is replaced

- Status: accepted
- Date: 2026-12-22

## Context

Posts and pages can be published only in the version the person saw: the caller sends `baseRevision` (the
`updatedAt` it read) and the write checks the version again. Plugin items could not. A plugin that checks a
draft and then publishes it could put an edit live that was saved in between, and nobody had checked it.

## Options

1. A version counter on each row. Exact, but it needs a migration and a second name for the same thing.
2. A hash of the content. No migration, but every caller has to compute it in the same way.
3. `updatedAt` as the version, as posts, pages and proposals already do.

## Decision

Option 3, with the same name and the same `conflict` everywhere.

- **Items.** `publishItem(…, id, baseRevision?)`, and `baseRevision` in the input of `saveItemDraft`. The
  write runs in one batch behind a guard that the item still has the version the service read, also when the
  caller names none. The guest links end in that batch; search, audit and hooks come after it. A refusal
  does none of them.
- **Schema screens.** The admin form sends the version it shows, for a save and for "Make live".
- **Older versions.** `restorePostRevision` and `restorePageRevision` take `baseRevision`; the admin API takes
  it in the address, as a restore has no body. The post editor sends the version it has open.
- **Plugin fields of a post (ADR 0052).** Saving them sets the post's `updatedAt` in the same batch. An
  approval of the version before is refused, and Approvals shows that the post changed after it was sent.
  `savePostPluginFields` takes `baseRevision` too, in the address as the body is the plugin's own data. It
  answers the new `updatedAt`, so the form can save again, also another app's box on the same screen.

`baseRevision` stays optional: a caller that has checked nothing has no version to name.

## Consequences

- No migration, and callers that send nothing work as before. Of two saves at the same moment the second is
  now refused, where it silently won before.
- Unpublishing an item takes no version, on purpose: it shows visitors nothing new and keeps the draft.
- Saving plugin fields moves the post up in the admin's list and brings a live post back in the published
  feed. An `updatedAt` the AI read before is refused. The change date for search engines stays as it was: it
  counted these fields already.
- An AI change that waits for a post becomes old when somebody saves plugin fields on that post, and cannot
  be approved. We accept it: a person changed the post after the AI read it. The owner sends it back and the
  AI proposes it again.
- `updatedAt` counts milliseconds on the clock of the machine that answers. Two saves in the same
  millisecond, or on two machines whose clocks differ by just the time between them, share one version. A
  check made between the two would then not notice the second. We accept that: the two times
  have to be equal to the millisecond. A counter (option 1) is the fix if it ever matters.
