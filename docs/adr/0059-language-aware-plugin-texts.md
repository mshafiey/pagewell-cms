# 0059 Language-aware plugin texts

- Status: accepted
- Date: 2026-12-21

## Context

A theme cannot pick a text by the page's language: the theme's own `words` are fixed by core, and a rule
may not name a language. So a plugin note heading ("Correction") cannot follow the
page locale. Also, plugin post fields (ADR 0052) are one value per post, while a post has one translation
per language, so a corrections note is in one language on every translation.

## Options

1. Plugins ship whole themes per language: heavy, and the owner's theme loses.
2. Plugin words: a plugin gives short texts in every supported language; core picks the page's locale.
3. For post fields: one more row per language, or a per-language value inside the same JSON.

## Decision

- **Words (built now).** `ctx.words.add({ key: { <every locale>: text } })`, once per plugin, checked at
  start by `PluginWordsSchema`: 1 to 50 keys, plain names (not ending in `Html`, and never `url`, `href`,
  `src` or `srcset` in any case, the names the theme check trusts as a link or load: `LINK_FIELD_NAMES`), every locale of `LocaleSchema` present, 1 to 200
  characters. While the plugin is on, the theme data has `appWords.<plugin prefix>.<key>` in the page's
  locale; printed escaped like any text. `get_site_data` lists `appWords` so the AI sees them.
- **Per-language post fields (built).** `postFields.add({ ..., perLocale: true })` stores
  `{ <locale>: value }` in the same `post_plugin_fields.data` (no migration); each value is checked by the
  plugin schema; the admin form shows one box per translation of the post; a live page and the
  structured-data maker get the value of the page's locale only (falling back to none, never to another
  language). Fields without `perLocale` stay one value for all translations.
  Details settled when built:
  - The `PUT` body is the whole map and replaces it. Its keys must be languages the post has a
    translation in; a translation left out has no value. A bad value is named by its language
    (`fa.note`).
  - The admin form saves one map per plugin; a translation whose inputs are all empty or unticked is
    left out.
  - The Apps list carries `postFields.perLocale`; `get_post` marks such fields `perLocale: true` so the
    AI reads the data as one value per language.
  - A plugin that turns `perLocale` on or off for stored rows: the old values no longer fit the new
    shape, so live pages leave them out until a person saves them again.

## Consequences

- A plugin heading follows the page language with no language name in any rule.
- Words cost no query: they live in the process registry like plugin blocks.
- A plugin that adds words must translate them into every supported language before it starts; a new
  core language fails such plugins at start until they add it (the same as theme words).
