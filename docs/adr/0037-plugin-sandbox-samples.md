# 0037 Plugin sandbox samples

- Status: proposed
- Date: 2026-12-20

## Context

The sandbox loads a sample site into an empty site and removes it again (ADR 0022). A business
plugin (news sections, questions) has content of its own; a new site that tries the sandbox should
see example content of the plugins it has, too.

## Options

1. Plugins write sample pages and posts: they would need core's sample format and photos.
2. Plugins ship example items of their own content types, loaded with the sample site.

## Decision

Option 2. `ctx.samples.add(type, items)`: up to 30 items of one of the plugin's own content types,
each with its slug and data in every locale Pagewell supports (like the core samples). Each locale's
data passes the type's schema at start, and the parsed copy is what loads.

- `pluginSamples(registry, state)` gives the samples of the plugins that are on; the server passes
  them to `startSandbox` and `switchSandbox`. They load published, in the site's locales, in the
  same guarded batch as the sample site.
- `items` joins the sandbox's content tables: a site with an item is not empty (the sandbox does not
  start), and stop removes every item. No real item can exist while the sandbox is on, since the
  content guard refuses every create.
- Plugin samples have no photos yet; that waits for a plugin that needs one.

## Consequences

- A plugin turned on after the sandbox started shows its samples only after a switch.
