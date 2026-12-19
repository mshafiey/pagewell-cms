# 0013 Workspace packages resolve to source in tests

- Status: proposed
- Date: 2026-12-19

## Context

Packages import each other (`@pagewell/schemas` tests check its locale list against
`@pagewell/i18n`). A package's `exports` map points at `dist`, so on a fresh clone
`pnpm test` would fail until something built the other package. Type checking has no such
problem: `tsc -b` follows project references and builds in order.

## Options

1. Build before every test run: slow, and a stale `dist` can hide a change.
2. Vitest aliases per package: one more list to keep in step with `exports`.
3. A custom export condition that points at `src`, set only by the test runner.

## Decision

- Each package's `exports` entry starts with `"@pagewell/source": "./src/index.ts"`, then
  `types` and `import` pointing at `dist`.
- `vitest.config.ts` sets `ssr.resolve.conditions: ["@pagewell/source"]` (tests run in
  Vite's server mode). Nothing else sets it: `tsc` resolves through `types` and the
  references, and published users get `dist`.
- The condition name is scoped, so no bundler or runtime picks it up by accident (unlike
  `development` or `source`, which some tools set on their own).
- A workspace package used only by tests is a `devDependency` with `workspace:*` and a
  `references` entry in the package's `tsconfig.json`.

## Consequences

- Tests run on a fresh clone with no build step and always see current source.
- `src` stays in each package's `files`, so the condition never points at a missing file.
- A new package copies the same `exports` shape.
