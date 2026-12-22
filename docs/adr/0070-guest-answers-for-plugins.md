# 0070 Guest answers for plugins

- Status: accepted
- Date: 2026-12-22

## Context

A plugin may need a guest's yes before one of its items goes live: a supplier checks a product, an author checks
an excerpt. Guest answer links (ADR 0061) take the answer, and the hook `preview_link:answered` tells the plugin.
The hook is not enough to decide a publish:

- it did not say through which link the guest answered, so two people asked about one item look the same;
- nobody is signed in when it runs, so a plugin has no actor to save with, and a save there could overwrite an
  edit made at the same time;
- a hook that fails or runs out of time is skipped, and the answer is lost for the plugin.

## Options

1. Let plugins save an item from a hook, as the system. A new kind of writer, with its own rights and races.
2. Core stores "approved" on the item. A business rule in the core.
3. The plugin reads the stored answers when it needs them.

## Decision

Option 3. `itemGuestLinks(deps, actor, type, id)` gives the plugin that owns the content type the item's open
guest links and its newest 50 answers. Every answer now names its link (`linkId`), here, in the hook, in the
admin API and in `list_guest_answers`. It needs the type's edit permission and refuses the AI, like every call
about guest links. The secret is never in it.

What an answer means stays the plugin's business. An answer says nothing about the version the guest saw. A plugin
that needs that keeps its own mark of the draft (a hash) with the link's id when the link is made, and counts the
answer only while the draft still has that mark.

## Consequences

- No migration: `guest_answers` has the link's id since ADR 0061.
- An answer counts from the moment it is stored, and no hook has to work for it.
- Answers stay after a publish; links do not. An item with a live copy gets no guest link (ADR 0041).
- One read costs three queries. With more than 50 answers on one item, the older ones are not seen.
