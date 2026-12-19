# 0011 Build, release and versioning

- Status: proposed
- Date: 2026-12-19

## Context

Projects built on core install it from npm and pin a version. Many small packages with
different versions would be hard to pin and test. Releases must be traceable.

## Decision

- Libraries build with `tsc -b` to ESM `.js` + `.d.ts`, unbundled. The admin builds with the
  Angular CLI to static files.
- **One shared version** for all `@pagewell/*` packages (Changesets, fixed group). Semver;
  while `0.x` a minor may break and says so in the changelog.
- Every published change carries a changeset. A "version packages" PR collects them; the
  owner merges it; GitHub Actions publishes with **npm trusted publishing** (OIDC, with
  provenance), tags `v<version>` and writes a GitHub Release. Never from a laptop.
- Pre-releases use the `next` dist-tag.
- Released database migrations are immutable; a fix is a new migration. Plugin migrations
  follow the same rule.
- Node engine floor `>=22.13` (checked again by the SQLite driver spike); CI on Node 22 and 24.

## Consequences

- Downstream projects bump one number. Unchanged packages also get new versions (accepted).
- `1.0.0` comes with a stable plugin contract and ports, decided in a later ADR.
