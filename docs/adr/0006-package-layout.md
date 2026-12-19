# 0006 Package layout and public API

- Status: proposed
- Date: 2026-12-19

## Context

The earlier codebase had raw-`.ts` private packages and apps that mixed HTTP, platform and logic.
Published packages need clear boundaries, few entry points and a small public surface.

## Decision

- Packages (scope `@pagewell`): `schemas`, `i18n`, `render`, `core`, `knowledge`, `mcp`,
  `server`, `admin`, `adapter-node`, `adapter-cloudflare`, `cli`, `plugin-sdk`, plus `create-pagewell`
  and first-party plugins. Purpose and exports: each package `README.md`.
- Dependency order: `schemas`, `i18n` → `render` → `core` → `knowledge`, `mcp` → `server`
  → adapters. Nothing depends upward. `admin` talks to the server over HTTP only.
- The public server app imports only `@pagewell/core/public` (ADR 0008).
- Each package has an explicit `exports` map; named exports only; internals in
  `src/internal/`. A `.d.ts` snapshot test guards the public surface.
- No new package without two real uses (`plugin-sdk` has two: first-party plugins and
  business repos; it stays a thin re-export plus test helpers).
- Tools: pnpm workspaces, Turborepo, TypeScript strict, Biome, Vitest, Playwright.

## Consequences

- Business repos and plugins see stable, documented entry points.
- Moving the pure renderer out of core lets the admin preview use it without core.
