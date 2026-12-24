# 0054 Plugin sample pages and posts

- Status: proposed
- Date: 2026-12-20

## Context

A plugin can ship sample items of its content types (ADR 0037), but a sandbox of a business still
looked like the core sample: the home page and the menu showed no block of the plugin, and there
were no posts of the business's kind. A business repo needs its sandbox to look like its real site.

## Options

1. Business repos keep their own full sample site: copies core's photos, lists and menus, and breaks
   when core's samples change.
2. Plugins add core pages and posts to the core sample: a small contract, the core sample stays the base.
3. A plugin replaces the whole sample per preset: too much for most plugins, and two plugins cannot mix.

## Decision

Option 2.

- `ctx.samples.pages(list)` and `ctx.samples.posts(list)`, once each per plugin, at most 12 of each (20 since ADR 0099).
  Every entry has a key and every locale Pagewell supports (a title and a slug; a page's blocks, a
  post's summary, rich-text body and `daysAgo`).
- At start: keys unique in the plugin; slugs unique among the plugin's samples, apart from every slug
  of the core samples and of earlier plugins' samples; each page's blocks pass the block check (core
  blocks and blocks of this or an earlier plugin). A broken sample fails the plugin's test, never a site.
- Loading: `pluginSamples` gives the items, pages and posts of the plugins that are on (keys become
  `<plugin id>:<key>`). The sandbox adds them to the chosen core sample before it builds the rows, so
  they get fresh ids, the same block checks, search rows and the same stop as core's sample.
- A page with `home: true` becomes the home page (the first plugin in config order wins); the core
  home stays as a plain page and menu links to it point at the new home. `menu` adds a main-menu link.
- Plugin sample posts have no category, tags or cover: those belong to the core sample.

## Consequences

- A news or gallery sandbox opens on a front page with the plugin's blocks.
- `pluginSamples` now returns `{ items, pages, posts }`, and `startSandbox`/`switchSandbox` take that
  object (was an array of item sets): a breaking change for direct callers in 0.x.
- The first setup's sample (`sampleStarter`) loads no plugin samples: plugins are off at that point.
