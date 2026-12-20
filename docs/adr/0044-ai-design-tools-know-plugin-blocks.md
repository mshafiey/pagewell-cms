# 0044 AI design tools know plugin blocks and themes

- Status: proposed
- Date: 2026-12-20

## Context

Plugins add page blocks (`ctx.blocks.add`, ADR 0031) and themes (`ctx.themes.add`, ADR 0032).
The AI designs pages and themes through the MCP tools (`get_theme`, `preview_theme`, the page
draft tools and the design guide). Today these tools do not tell the AI that plugin blocks exist:

- the AI sees a plugin block kind only in the error text when it uses an unknown block;
- `get_theme` checks only the section kinds that live pages use, so a theme can miss
  `section-<kind>.html` for a plugin block nobody has placed yet, and the AI cannot restyle it
  without guessing its fields;
- plugin themes are not listed to the AI at all.

Every business layer (news, gallery, later others) will add blocks. Without one shared rule, each
layer would need its own design tools, and the AI could not design a page with them.

## Options

1. Each plugin adds its own MCP design tools: works, but every layer repeats the same work and the
   AI learns a different tool set per site.
2. Core describes plugin blocks and themes in its existing design tools: one change in the core,
   every layer gets it by adding a block with a description.
3. Do nothing until a layer needs it: the gallery and news layers already need it.

## Decision

Option 2.

- `ctx.blocks.add` takes two new fields: `description` (one plain sentence for the AI, at most
  200 characters) and `sample` (one valid `data` object). Both are required for new blocks; a
  sample that fails the block's own schema is a start error.
- The design tools show plugin blocks next to core blocks, in one list: kind, label, description,
  field names with their types, the sample, and the plugin it comes from. Only blocks of plugins
  that are on are shown.
- `get_theme` reports a note (not an error) for every plugin block whose template the theme does
  not override, so the AI knows it may restyle it. The default template from the plugin stays.
- Plugin themes appear in the theme part of the design tools (id, name, one-line description).
  Choosing one goes through the existing preview step; a person applies it (ADR 0032 unchanged).
- The AI's rights do not change: it still edits drafts and the theme preview only (drafts-only
  rule). No plugin gets a new design tool of its own; special work (for example a video) stays a
  plugin MCP tool under ADR 0029.
- All text the AI reads here comes from plugin code, never from visitors or page content.

## Consequences

- A new business layer gets AI page and theme design for its blocks by adding `description` and
  `sample`. No new design tool, no core change.
- The AI's design list grows with each plugin; the list stays short (one line per block plus
  fields) to keep tokens low.
- Existing plugin blocks in the news and gallery repos must add `description` and `sample`.
- Next: build it in the core (schema field, design tool output, `get_theme` note, tests), then
  update the news and gallery blocks.
