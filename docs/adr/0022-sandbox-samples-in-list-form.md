# 0022 Sandbox samples live in core, written in list form

- Status: proposed; the samples' place and the guide's examples changed by ADR 0071
- Date: 2026-12-19

## Context

A site with no content can try a sample site (the sandbox) and turn it off again. The earlier
codebase wrote its samples with rows typed into sections (`team`, `faq`, `stats` …) and turned
them into lists with a converter when they loaded; it also cleared a design table that the new
baseline dropped. The converter was not ported (old rows are the data-move script's job). The AI's
"pages" guide takes one example per block from the samples, and renderers need the same data for
previews. The samples are large text: about 100 KB gzip as separate files.

## Options

1. Keep the samples in core and write them as they load: lists with their entries in every
   language, and pages that show them with `list-*` blocks. One source for the sandbox, the
   guide and renderers; core grows.
2. A separate samples package: core stays small, but the guide and the sandbox then need a
   package below them or a callback, for data only core reads today.
3. Keep row sections and port the converter: two shapes of the same data to test forever.

## Decision

- Samples are core data (`modules/sandbox/samples`), one per template (`personal`, `company`),
  published read-only as `@pagewell/core/sandbox`. Every text has every supported locale.
- Rows live in `Sample.lists`; a block points at a list with `listRef(n)`, a placeholder id swapped
  for the real id at load, like `photoRef` and `categoryRef`. No sample section types rows.
- Loading checks every block with `parseBlocks` and every list with `ListSchema`; a sample that
  breaks a schema fails a test, not a site.
- The load is one guarded batch with its audit row; it writes no table outside the baseline.
- Sample writers are disabled users named by their fresh id, so a real username never blocks a load.
- `assertNoSandbox` is the content guard (`registerContentGuard`, ADR 0021): while the sandbox is on,
  every content create is refused (one extra query per create). `sampleStarter(files)` is the
  starter the first setup takes (`setupSite`): blog sites get the personal sample.
- The pages guide is built from the block list and the samples, and saved as `pages-guide.gen.ts`
  by a file snapshot test (`vitest -u` rewrites it), because building it costs a cold start.
- The core size budget grows to hold the samples.

## Consequences

- A new block or field needs a sample block, or the guide test fails for a missing example
  (row blocks have a hand-written example, since samples keep rows in lists).
- The sample photos are not in core: they ship with the admin and are read through `Assets`.
- If core's size becomes a problem, option 2 is still open: the `./sandbox` entry is the seam.
