# 0031 Plugin page blocks

- Status: proposed
- Date: 2026-12-20

## Context

A business plugin needs its own page sections (a news site's home-page sections and breaking-news
bar, ADR 0029). Core blocks are a closed Zod union in `@pagewell/schemas`, and the theme draws each
section with its `section-<kind>.html` part.

## Options

1. Open the core union to plugins: every typed consumer of `Block` would have to handle unknown kinds.
2. Keep the union closed and add plugin blocks next to it: their own schema, their own template.

## Decision

Option 2. `ctx.blocks.add({ name, label, fields, template, css })`:

- The block type (section kind) is `<plugin id>-<name>`, at most 40 characters; the name of a core
  block is refused. Kinds are kept for the whole process, like plugin permissions.
- `parseBlocks` checks a plugin block's `data` with its schema on every page save; in strict mode
  (the AI) unknown fields are refused as for core blocks. A live page keeps plugin blocks that pass.
- `template` and `css` pass the theme checks at start (parse, markup, CSS rules) and, in addition,
  plugin CSS may not name a physical side (`left`, `right`, `margin-left`, …): logical properties only.
- When drawn, the theme gets `section-<kind>.html` from the plugin unless it has its own file of that
  name, and the plugin's CSS goes before the theme's, so a theme can restyle it. Template values are
  escaped as in every theme. While the plugin is off, its sections have no part and draw nothing.
- No sandbox sample per plugin block: plugin samples are a later extension point.

## Consequences

- A plugin adds a section kind in one call; a theme can override how it looks.
- The page designer screen and the AI's pages guide do not list plugin blocks yet: a plugin explains
  its blocks in its own guide (`guides.add`). Photos in a plugin block load by `mediaId` like core ones.
