# 0101 One AI note for each plugin item

- Status: accepted
- Date: 2026-12-25

## Context

A person can leave notes for their AI about the site, a post or a page. An item of a plugin (a product, an event) had no
such note, so the person had to explain in a chat which item they meant. They want to write the note beside the item, change
it later, and save it without publishing anything.

## Options

1. A field in the item's own data. Saving it would change the draft, and each plugin would build it again.
2. Many notes for one item, as for the site. A form then needs a list, and "change my note" has no clear meaning.
3. The core's AI notes with a new target "item", and one open note for each item.

## Decision

Option 3.

- `targetType` "item" with the item's id. No migration: the column has no check on its values.
- `GET` and `PUT /api/admin/ai-notes/items/:id`. A save changes the text of the open note, an empty text removes it. After the
  AI marked it done, the next text is a new note, so the history stays. `POST /ai-notes` does not take this target.
- `list_ai_notes` says which item a note is about (`item`: type, language, address). The AI changes the draft with the
  plugin's own tool and calls `mark_ai_note_done`.
- Rights stay as they are: owner and admin write notes; the AI reads them and marks them done, and never writes one.
- 50 open notes on items, counted apart from the 50 for the rest of the site.
- Moving an item to the trash marks its note done.

## Consequences

- A plugin's own screen can show the box with two calls and no storage of its own.
- A note never changes the item, its live copy or the version a guest link shows.
- Two people who write the same note at the same time: the last save wins.
