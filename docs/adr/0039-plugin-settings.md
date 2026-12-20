# 0039 Plugin settings

- Status: proposed
- Date: 2026-12-20

## Context

A business plugin needs settings the site owner chooses: how long visitor entries are kept, how
prices show, the account number shown for bank transfers. The contract has had a `settings` schema and
a `pluginSettings.<id>` place in the core settings since ADR 0029, but no way to save them: each
plugin wrote its own read helper and its own admin route, public routes could not read them at all,
and any signed-in person could read every plugin's values in the general settings answer.

## Options

1. Each plugin keeps its own routes and helpers: every copy can get the people-only rule or the
   audit wrong, and the admin panel has no common screen.
2. A new table per plugin: a migration and a second write path next to the settings service.
3. Core serves the routes and the read, on the existing `pluginSettings` key and the settings service.

## Decision

Option 3. No new table and no migration.

- **Schema with defaults.** `settings` is a Zod object whose every field has a default: `{}` must
  parse to an object, checked at start. A stored value that no longer fits gives the defaults.
- **Read.** `readPluginSettings(deps, id, schema)` (cached settings) for admin routes, tools, jobs and
  hooks; a public route's call gets `settings(schema)`, from the one settings query its on-check
  already makes. Head tags get the parsed settings, now the defaults when unset (was `undefined`).
- **Write.** Core adds `GET` and `PUT /api/admin/plugins/<id>/settings` to every plugin with a
  schema, claimed before `setup` so a plugin route on the same path fails the start. Both need a
  person with `settings:manage` (owners and admins), and are a 404 while the plugin is off. `PUT`
  replaces the plugin's values after its schema parses the body, through `updateSettings` (people
  only, the `settings.update` audit row, cache, site version); the server adds the `plugin.request`
  audit row as for every plugin write. The other plugins' values are read from the database, not
  the cache, before the save.
- **Admin screen.** `settingsFields` (from `screenFields(schema)`, the ADR 0036 field kinds) draws the
  form at `/apps/<id>/settings`, so the screen name `settings` is taken. Fields the form does not
  show are sent back unchanged. The Apps list carries the form only while the plugin is on, and only
  to people with `settings:manage`.
- **AI.** No MCP tool reads or writes plugin settings; the `settings` resource is never AI-safe.
- **Visibility.** The general `GET /api/admin/settings` no longer returns `pluginSettings`.
- **No secrets.** Settings are plain data any owner or admin reads and the backup copies: never an
  API key, password or token. Plugin code still gets only `PluginDeps`, without the server secret.

## Consequences

- A plugin gets a saved, checked, audited settings screen with no admin code; `plugin-analytics`
  drops its own routes and `analytics:manage`, and its schema gains `provider: "none"` as default.
- Two saves of different plugins at the same moment can still overwrite each other (one key holds
  all plugins); fine for an owner-only screen, revisit if it shows up.
- Nested objects and lists (an account with several parts) have no form inputs yet: they keep their value, and a
  plugin sets them through its own admin route until a second plugin needs a nested form.
- The core size budget grows by 4 KiB.
