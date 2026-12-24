# 0099 Sample categories and tags of a plugin

- Status: proposed
- Date: 2026-12-24

## Context

A plugin ships pages and posts for the sample site (ADR 0054), but its posts had no category and no tag. A news site is
its categories: its section with the newest stories of each category could not be in the plugin's own sample.

## Options

1. The posts use the categories of the sample site they load with: a news story then stands under "Walks".
2. The plugin ships categories and tags, named by a placeholder id and a key.

## Decision

Option 2: `samples.categories` and `samples.tags`, once each per plugin, 1 to 12 of each.

- A category has a `ref` from `sampleCategoryRef(n)`, like a sample photo (ADR 0066). A sample post names it as its
  `category`, and a block of a sample page wherever it holds a category id. Items cannot name one.
- A tag has a `key`; a sample post lists keys.
- At start: a name and a slug in every language, known icons and colors, no unknown ref or key, and no address that
  a sample site or another plugin uses.
- A plugin may now ship 20 sample pages and 20 sample posts (12 before): a news front needs a few stories per category.

## Consequences

- They load and leave with the sample, like everything in it.
- The categories of the sample site stay beside those of the plugin.
