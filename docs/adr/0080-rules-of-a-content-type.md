# 0080 Rules of a content type: publish check and server-only fields

- Status: accepted
- Date: 2026-12-22

## Context

A plugin may need a rule before an item goes live, for example a sign-off for exactly these words, and fields that
record it. Today it can hold both only in its own routes and tools. The generic screens (ADR 0036) call the item
services directly: they would publish without the rule and save a typed-in sign-off. Such a plugin cannot use them.

## Options

1. Hooks before a save and a publish that any plugin may listen to. One app could then stop another app's items, and
   the order of listeners matters.
2. Rules on the screen. The plugin's own routes, tools and later ways in would need them again.
3. Rules on the content type, applied by the item services.

## Decision

Option 3. Three optional parts of `contentTypes.register`:

- **`checkPublish({ deps, actor, item })`** answers reasons; one or more refuse the publish as a `conflict`, and the
  admin shows them. It runs inside `publishItem`, after the permission and version checks. It gets a copy of the draft
  that was read, that same draft goes live, and only while the item is still that version (ADR 0072). So a check on
  one version never lets another one through. Only an empty list says yes: a check that throws, or answers anything
  but a list of texts, stops the publish.
- **`serverFields`** names top-level fields. `saveItemDraft` ignores them in its input and keeps the stored values. It
  does not refuse them: a caller that reads an item, changes one field and sends all of it back is right.
- **Who writes them:** only the plugin's code, with the last argument of `saveItemDraft`, in a route or tool of its
  own. Core refuses it for an AI actor, so no plugin can hand this to the AI by mistake (ADR 0007). A name that is
  not in `serverFields` is a programming error.
- **`serverFieldsOnSave(stored, draft)`** answers the names of the stored fields that stay with a new draft; without it
  all of them stay. A plugin needs it for a sign-off that must end when the words change, and must not count again
  when they change back. It runs for the AI's saves too, so it can only keep or drop a field, never bring in a value.
- **Missing is the safe state.** A stored value that today's schema refuses, or gives back changed, is dropped at the
  next save, the others stay; if the schema does not say which one is wrong, all are dropped. A dropped sign-off is
  asked for again; a wrongly kept one would let something go live. Values that plugin code writes over are not
  checked first, so a plugin can repair an item.
- **The schema writes none of them.** Zod schemas can fill one field from another. After the last parse, a value that
  plugin code wrote must be unchanged, else the save throws. A field nobody wrote stays missing, whatever the schema
  puts there. So its default is allowed but not stored: core cannot tell a default from a value taken from the input.
- A schema screen with a server-only field in its form fails at start.

## Consequences

- The rules hold on the screens, in the plugin's own routes and tools, and on any later way in that uses the services.
- Every write of an older draft over a newer one must go through `draftToSave`, so that server-only fields stay as
  they are stored now.
- A sign-off route must take the version the person saw from the request, or it signs off words nobody read.
- The rules see the address and language of an item only in `checkPublish`; a plugin compares them there if they matter.
- The check covers this item's version. Other rows it reads can change right after it.
- Samples of a plugin go live in the sandbox without the check: they are the plugin's own data, on a site of samples.
- `getItem` and `listItems` still show server-only fields, also to an AI tool that returns the whole item. A field that
  must stay hidden is the plugin's to leave out.
