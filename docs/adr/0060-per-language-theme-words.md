# 0060 Per-language theme words

- Status: accepted
- Date: 2026-12-21

## Context

A theme prints fixed texts with `{{words.*}}`, but those words are Pagewell's own (`themeWords`): a theme
cannot add its own ("Read more", a footer line) or change one, so it writes them into a template in one
language. ADR 0059 gave plugins language-aware words; themes (written by the owner's AI, or shipped by a
plugin, ADR 0032) need the same, and the AI must see them.

## Options

1. A `words` field on the theme: a new column in `themes`, and changes to Apply, its undo copy and the
   preview. A migration for a few short texts.
2. A theme file `words.json`: files already travel through every theme path (preview, Apply, undo,
   `set_theme_files`, plugin themes, `get_theme`), so nothing is stored in a new way.

## Decision

Option 2.

- `words.json` is the only JSON file a theme may have: `{ "<key>": { "<locale>": "text" } }`.
  `ThemeWordsSchema` keeps ADR 0059's rules: 1 to 50 keys, plain names (`PluginWordKeySchema`: never
  `url`, `href`, `src`, `srcset` in any case, never ending in `Html`), 1 to 200 characters, plain text.
- Unlike plugin words, a key needs only one language: a theme is written for one site, and a later core
  language must not break a live site.
- `checkTheme` makes a bad file an error, so such a theme is never saved or started.
- On a page the words in the page's language join `{{words.*}}`; a theme word wins over Pagewell's word
  of the same key. A key without the page's language falls back to Pagewell's word of that key, else is
  absent: never a text in another language. Printed escaped like every field not ending in `Html`.
- `get_theme` lists the valid words as `theme.words`; its description and the design guide tell the AI to
  give every word in every language of the site.

## Consequences

- A theme can name and rename its fixed texts per language with no rule that names a language.
- Words are parsed once per theme change, with the templates: no query and no per-request cost.
- `get_site_data` still lists only Pagewell's `words`; the theme's come from `get_theme`.
