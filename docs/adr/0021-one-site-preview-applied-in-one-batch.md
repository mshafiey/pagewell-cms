# 0021 One site preview, applied in one batch

- Status: proposed
- Date: 2026-12-19

## Context

Live pages, menus, the look, the site texts, lists and the theme have no draft of their own. The
owner and the owner's AI must be able to change any of them, look at the result, and only then put
it live. The AI must never change the live site (ADR 0007). A request on a small hosted database
has a tight CPU and query budget, so going live cannot parse every page in the server.

## Options

1. A draft column per table: many save paths, and no single "look at everything, then apply".
2. One site preview that holds only what differs from the live site, stored as parts, moved to the
   live tables by the database in one batch.

## Decision

Option 2.

- **Parts.** The site is cut into parts with a key: `look`, `texts`, `theme`, `menu:<key>:<locale>`,
  `page:<id>`, `list:<id>`. `site_draft` holds one row per changed part (`data` null = removed),
  with the time the live part last changed (`live_at`) and a new `rev` on every write.
- **Checks run when a part changes**, on that part only (schema, photos, links, the page's search
  rows), never at apply.
- **Steps.** Every change is a step with both sides of its parts, so undo and redo work after a
  reload. The newest 100 steps are kept, fewer when they are big. "Throw away" is a step too.
- **Changed meanwhile.** A change sends the `rev` of each part it saw; another `rev` is refused.
  Apply compares `live_at` with the live row and names the part a person changed live meanwhile.
- **Apply** is for people with the right to publish pages and change the look, never the AI. It
  moves the rows with `INSERT … SELECT … FROM site_draft, json_each(…)` in one guarded batch, keeps
  what was live before (the last 5 applies, for "go back"), and bumps the site version once.
  "Go back" puts an older site into the preview as a step; a person applies it again.
- **The AI** reads a short map of the website and changes the preview only. It may undo its own
  newest step.
- **Content guard.** Services that make new content call `assertMayAddContent`. A module that
  must stop new content for a while (sample content) registers one `ContentGuard` at startup.

## Consequences

- One way to the live site, and nothing goes live unseen; visitors still read live rows only.
- The preview shares storage with the live site, so it is capped (200 parts of 200,000 characters).
- The content guard is module state, like plugin permissions: one per process.
