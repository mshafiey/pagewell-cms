# 0036 Plugin schema screens

- Status: proposed
- Date: 2026-12-20

## Context

A business plugin's content (news sections, questions, artworks) needs a place in the admin panel
where a person lists items, edits a draft and makes it live. Plugins ship as npm packages; if each
one shipped Angular code, the admin build would depend on every plugin and plugin code would run in
the signed-in admin page.

## Options

1. Per-plugin Angular screens loaded at run time: full freedom, but plugin code runs with the
   person's session in the browser, and the admin build must know every plugin.
2. A screen declared as data: the admin panel draws a generic list and form from a field list.
3. Read the plugin's Zod schema in core: core stays free of Zod (`Parser` only), so no.

## Decision

Option 2, for content types only.

- `ctx.screens.add({ name, label, type, fields })`. `type` is one of the plugin's own content types
  (registered first). `fields` is a plain list (`text`, `textarea`, `number`, `checkbox`, `choice`),
  checked with `PluginScreenSchema` at start; `screenFields(zodObject, labels?)` in the SDK makes it
  from the type's Zod object through Zod's own JSON Schema, so the form follows the schema. Nested
  objects and lists are refused: such a type keeps its own admin routes.
- Core adds five admin routes under `/screens/<name>/items` (list with the site's locales, read,
  save draft, publish, unpublish) on the item services, with the type's `edit` and `publish`
  permissions and the plugin-on check. The form draws inputs only; the type's schema checks every
  save, and publishing stays people-only (ADR 0007).
- The Apps list (`GET /api/admin/plugins`) carries each plugin's `screens`, empty while it is off.
  The admin menu links to `/apps/<plugin>/<screen>`; text is shown as text, never as HTML.

## Consequences

- A plugin gets a list and an edit screen for its content with no admin code.
- Screens for a plugin's own tables (e.g. a form inbox) are not covered; such data keeps admin
  routes, and a read-only list kind can be added when a second plugin needs it.
