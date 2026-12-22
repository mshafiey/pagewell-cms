# 0071 Sample sites in their own package

- Status: accepted
- Date: 2026-12-22

## Context

The sandbox samples lived in core (ADR 0022): about 100 KB of core's 424 KB gzip budget, and the budget
was full, so no core feature could be added. They are content, not rules. ADR 0022 left the way out open:
a separate samples package, with the `./sandbox` entry as the seam. Three places in core read the samples:
the sandbox, the examples of the AI's "pages" guide, and the start check that no plugin sample repeats a
slug of a core sample.

## Options

1. Raise the core budget: no work, and core keeps growing with content.
2. `@pagewell/samples`, imported by core: core looks smaller, but still depends on the content, and the
   two packages need each other (types one way, data the other).
3. `@pagewell/samples` above core; core gets the content passed in.

## Decision

- Option 3. `@pagewell/samples` holds the content of both sites and its tests. It depends on core for the
  sample types and placeholder ids (`@pagewell/core/sandbox`). Core never imports it, not even in a test.
- Core keeps the mechanism: start, switch, stop, the guard and the plugin samples. `startSandbox`,
  `switchSandbox` and `sampleStarter` take a `SampleSource`: the sample sites and the files of their photos.
- The Business and voice text is part of a `Sample` (`business`), so a site is one object.
- `@pagewell/server` passes `SAMPLES` in. Adapters, the CLI's site and projects change nothing.
- The slug check is `checkSampleSlugs(registry, sites)`. It runs where both sides are known: in
  `createServer`, in `pagewell build` and in the plugin SDK's `testPlugin`.
- The guide's block examples are written in core (`blocks/guide.examples.*.ts`), with the same text as before.
  A block without an example is a type error.
- Core's tests use two tiny sample sites of their own.
- The core budget goes down from 424 KB to 347 KB: the size after the move plus about 18 KB for the next
  features. The samples get 110 KB.

This replaces the first and the seventh rule of ADR 0022 (where the samples live, where the guide's
examples come from). Its other rules stay.

## Consequences

- Core is about 97 KB smaller. A Worker bundle keeps its size: the server still ships the samples.
- A repository that pins core packages one by one must also pin `@pagewell/samples` when it uses the
  server, the CLI or the plugin SDK.
- A new block needs an example in core and a sample in the samples package; a type and a test ask for them.
- A site with other sample sites only needs an option on the server. Not added: nobody needs it yet.
