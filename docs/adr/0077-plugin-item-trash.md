# 0077 Trash for plugin items

- Status: accepted
- Date: 2026-12-22

## Context

Items of plugin content types (ADR 0029) can be saved, published and taken off the site, but never deleted. A
wrong or old item stays in every admin list for good. Posts and pages have a trash: only what is not live
goes there, people put it back or delete it for good, and a weekly job deletes it after 30 days.

## Options

1. Delete an item at once: simple, but one wrong click loses the content.
2. Each plugin builds its own trash: repeated work, and core reads cannot know about it.
3. The trash of posts, for items: a `trashed_at` column on `items`, one set of rules in core.

## Decision

Option 3. Where posts have a rule, items have the same one:

- **Not live first.** A live item is refused with "take it off the site"; nothing leaves the live site by one
  click. So a trashed item has no live copy, and every public read (pages, lists, blocks, search, sitemap,
  feed) already leaves it out: those read live copies only.
- **People only, with the type's `publish` permission.** Posts have `posts:delete`; a content type has only
  `edit` and `publish`. `edit` may belong to the AI, and a new permission would leave every existing plugin
  without a trash. Whoever may take an item off the site may also remove it.
- **Hidden.** `listItems` leaves it out, `getItem` answers `not_found`, a save or publish is a `conflict`.
  Its guest links end in the same batch and do not come back.
- **The slug stays taken** until the item is deleted for good, so putting back never fails. The message for a
  taken slug says that the item is in the trash.
- **Deleted for good** by a person, one at a time, or by the weekly job after `TRASH_KEEP_DAYS` (30), at most 90
  a run. Guests' answers go with it.
- Trash, put back and delete write an audit row and send `item:afterChange`. There is no `content:live`: a
  trashed item was not live. The weekly job writes one audit row and sends no hook, as for posts.
- Stopping the sample site deletes all items, also those in the trash.

## Consequences

- Every app with a schema screen gets the trash routes without own code; other plugins call the services.
- No "empty the trash" for items yet; the list shows the last 100 trashed.
- A photo used only by items in the trash counts as unused, as for posts: whoever deletes it finds the item
  without it after putting it back.
- Four addresses under a plugin's `screens/<name>/` now belong to core; a plugin that made one of them itself
  fails at start.
- An item keeps no older versions; that is a later step. Update 2026-12-22: ADR 0079.
