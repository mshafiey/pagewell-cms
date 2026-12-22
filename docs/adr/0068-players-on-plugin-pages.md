# 0068 Players on plugin pages

- Status: accepted
- Date: 2026-12-22

## Context

A page section and a post can show a video or a sound of another site as a click-to-load player. An
item of a plugin (a product, a work) could only show a link. A plugin cannot make a player itself: its
data never prints raw HTML and never loads a file (ADR 0042). A player in a post's text was also drawn
as a link, because the page gave the text renderer no words and no script.

## Options

1. A platform part `{{>pw.player}}`: a new name for themes and their checks, only to print one field.
2. A plugin builds the frame itself: every plugin repeats the allow-list, and one mistake loads a
   foreign frame before the visitor agrees.
3. A field name core knows, as `mediaId` is for photos.

## Decision

Option 3.

- `playerLink` in a plugin's data (item view, block loader, post fields) gets `playerHtml` beside it,
  made by core from the services of `@pagewell/schemas`. An unknown link gives an empty text.
- Rich text on live pages gets the player's words, so a player in a post or an item plays there.
- `renderPage` adds `/ui.js` when the drawn page has a player, so no part has to remember it.

## Consequences

- Nothing is asked of the other service before the visitor's click, on every kind of page.
- The site data the AI reads, and previews (which run no script), still have the link to the service.
- `itemFields` takes the page's language and photos instead of its sources: a breaking change for
  direct callers in 0.x.
- `playerLink` is a taken name in plugin data.
