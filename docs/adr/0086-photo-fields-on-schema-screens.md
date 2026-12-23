# 0086 Photo fields on schema screens

- Status: accepted
- Date: 2026-12-23

## Context

A plugin's schema screen (ADR 0036) draws text, numbers, checkboxes, choices, lists and groups. A field
that holds a media id, like the photo of an artwork, was drawn as a text input: a person had to copy a
26-letter id by hand. The admin panel already has a photo input for sections (pick from the media
library or upload), but a screen could not ask for it.

## Options

1. Read photo fields from the key name (`mediaId`), as the section forms do: no change for plugins, but a
   name decides the input and a plugin cannot name its field freely.
2. A mark in the Zod schema: `PhotoIdSchema` in `@pagewell/schemas`, an id with `.meta({ input: "photo" })`.
   `screenFields` reads the mark from Zod's JSON Schema.
3. A third argument of `screenFields` that lists the photo keys: one more place to keep in step with the
   schema.

## Decision

Option 2.

- `PluginScreenField` and the fields of a `group` have a new kind `photo`. `screenFields` makes it from a
  string with the mark `input: "photo"`; the label rules stay the same.
- The admin panel draws it with its photo input (choose or upload, show, remove) and saves the media id;
  a removed photo is left out of the save.
- A list of photos is refused, as before: it needs its own input, and a plugin whose photos carry more
  data (a role, an alt text per language) keeps its own admin route.
- The plugin's schema still checks every save. Core does not check that the media exists: a page draws a
  deleted photo as no picture (ADR 0066).

## Consequences

- A plugin gets a photo input with one schema change and no admin code. It works on schema screens, in
  plugin settings and in plugin post fields, which all use `screenFields`.
- The AI keeps writing media ids through the plugin's own tools; the intro guide says to upload the photo
  first.
