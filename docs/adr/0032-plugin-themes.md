# 0032 Plugin themes

- Status: proposed
- Date: 2026-12-20

## Context

A business repo wants to ship its look (a news site's templates) with its plugin. A site has one
theme, set through the site preview (`set_theme`) and made live by a person with Apply.

## Options

1. A theme store next to the site's theme, picked in settings: a second way for a look to go live.
2. The plugin ships a theme; choosing it puts it in the site preview like any other theme change.

## Decision

Option 2. `ctx.themes.add({ name, theme })` returns a handle with the id `<plugin id>:<name>`:

- At start the theme must parse as a `Theme` and pass `checkTheme` with no error (every required
  file, templates parse, safe markup and CSS), and its CSS may not name a physical side (ADR 0031).
- Core adds the admin route `POST /api/admin/plugins/<id>/themes/<name>` for each theme: plugin
  on, the preview's permission (`pages:edit`), audited like every plugin write. It puts the theme in
  the site preview as one step, with the same checks as `set_theme`. The live site keeps its theme
  until a person applies the preview.
- Core owns that route, not the plugin: the preview services need the full request services, and
  plugin code never gets the server secret (ADR 0029). Core has no theme picker screen yet.

## Consequences

- A theme from a package goes live only through the preview and Apply, like every other look change.
- A later admin theme screen can list `plugin.themes` for every installed plugin.
