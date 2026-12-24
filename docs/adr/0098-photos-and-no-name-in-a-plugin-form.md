# 0098 Photos and "without my name" in a plugin's drawn form

- Status: proposed
- Date: 2026-12-24

## Context

The tip form of the first Pagewell took photos and had a tick "Send without my name". Plugin forms accept photos
(ADR 0051), but core draws them without a photo input (ADR 0087, ADR 0093), and an optional name box alone does
not tell a careful reader that a tip may be sent without a name.

## Options

1. Two new input kinds: a photo is not one of the form's `fields`, so the word would mean two things.
2. Two optional parts of the view, `photos` and `anonymous`.
3. The plugin brings its own script: not allowed on public pages.

## Decision

Option 2.

- `photos: { label, hint?, max, maxBytes? }` draws one file input. `/forms.js` checks the number and the size, then
  sends the request of ADR 0051. The server's own limits stay the rule; the numbers of the view only save an upload.
- `anonymous: { label, inputs }` puts the named inputs behind a tick. Ticked, they are hidden and never sent, also when
  something was typed. Without any of these inputs (the settings switched them off) there is no tick.
- In a section, core leaves `photos` out when the plugin's form takes none.

## Consequences

- A visitor without JavaScript cannot send, as with every form of the site.
- The numbers stand twice in a plugin: in its form and in its view.
