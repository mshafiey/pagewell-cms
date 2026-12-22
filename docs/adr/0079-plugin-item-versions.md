# 0079 Older versions of plugin items

- Status: accepted
- Date: 2026-12-22

## Context

A save of a plugin item (ADR 0029) replaces its draft, and nothing of the draft before is kept. Posts and pages
keep a snapshot before each save in the `revisions` table, the last 20, and a person can bring one back. Items
differ in two ways: their data has the shape of a plugin's schema, which an update of the plugin may change,
and it may hold fields that only the plugin's own code writes, for example an approval (ADR 0080).

## Options

1. A table of its own for the versions of items: a second set of the same rules.
2. The table and code of posts and pages, with items as a third kind.

## Decision

Option 2, without a new migration:

- **Kept.** Every save that changes an existing item keeps the draft before it, in the batch of the save: the last 20 per
  item. Publish, unpublish and the trash keep none, as they do not change the draft. The versions go when the
  item is deleted for good.
- **A save that changes nothing keeps none**, so a sync that saves the same data again does not push out the real
  versions. Posts and pages keep one for every save, as before.
- **Bringing one back is a save.** `restoreItemRevision` makes the version the draft, and the draft it replaces
  becomes a version, so it can be undone. The live copy never changes, so the type's `edit` permission is
  enough. It is for people only. `baseRevision` works as in `saveItemDraft` (ADR 0072). The audit row names the version.
- **The address belongs to the version**, as for posts. While the item is live its address cannot change, and a slug
  may be taken: both are refused with the message a save gives.
- **The schema of now decides.** A version it refuses does not come back: a `validation` error says so and names
  the fields. Core never repairs old data.
- **Server-only fields are not part of what comes back** (ADR 0080). The version keeps the full draft, but bringing it
  back never takes a server-only field from it: the value stored now stays, and `serverFieldsOnSave` decides, as for
  any save. So an old approval never returns, and one that ends when the words change ends here too.

## Consequences

- Without `serverFieldsOnSave` an approval of now stays, on the older words. A type whose approval belongs to the exact
  words needs that function, as for any save.
- Each save of an item runs two statements more.
- Photos used only by an older version count as unused, as for posts.
- A version saved by a user id the site does not have (a plugin job) names nobody.
- Two more addresses under a plugin's `screens/<name>/` belong to core.
