# 0017 Services take `Deps` built from the platform

- Status: proposed
- Date: 2026-12-19

## Context

The first core modules (settings, audit, slugs, trash) need the database, a cache, the time,
ids, a logger and hooks. The earlier codebase built its `Deps` from Worker bindings and read
the operator's plugin list from an environment variable filled from a per-site file. Core now
knows no platform (ADR 0004) and reads no environment or files, and tests must count the
queries a request runs (free-plan budget).

## Options

1. Services take the whole `Platform`: simple, but every service then sees every port, and
   per-request things (logger with request id, hooks) have no home.
2. Services take `Deps`, a small per-request view built from the `Platform`: one place to add a
   field when its first caller needs it.
3. A dependency-injection container: more code than the problem needs.

## Decision

- `Deps` = `db`, `kv`, `clock`, `ids` and `config` from the `Platform`, plus `log` (with the
  request id) and `hooks`. `createDeps(platform, requestId)` builds it once per request.
  A field is added with its first caller (`storage` comes with media).
- Services take `deps` first and the `Actor` second; they accept a `Pick<Deps, …>` when they
  need less, so scheduled jobs can call them without an actor.
- The operator's plugin list is `CoreConfig.allowedPlugins` (missing: every installed plugin).
  The adapter reads it from its own config; core never reads site files.
- A change and its audit row go in one batch where the service can, so neither is written alone.
- `@pagewell/core/testing` exports `createTestDeps()` (fresh database, fixed clock, sequential
  ids, in-memory fakes) and `createTestDb({ onQuery })`, which reports each statement after the
  migrations. Module tests use them to record the queries per request.

## Consequences

- Services stay plain functions; tests build `Deps` in one line.
- Hooks are made per request; how plugins register their handlers on them is decided with the
  plugin contract (P19).
- Query counts are statements, batch parts included, which matches how hosted SQLite counts them.
