# 0033 Plugin jobs

- Status: proposed
- Date: 2026-12-20

## Context

A business plugin needs background work, e.g. removing visitor entries from its own table after 90
days (ADR 0029). The server has one jobs runner (`runJobs`) that every adapter calls every few
minutes, with a frequent tier and a weekly tier remembered in `Kv`.

## Options

1. A schedule per job (cron text): flexible, but every adapter would need a scheduler of its own.
2. The runner's two tiers: `run` (every call) and `week`.

## Decision

Option 2. `ctx.jobs.add({ name, every: "run" | "week", run(deps) })`:

- The runner calls plugin jobs after core's in the same tier, in config order, reported as
  `<plugin id>: <name>`. Each runs only while its plugin is on (otherwise it answers "off").
- A job gets `PluginDeps`: no server secret, as for routes and hooks.
- A failing job is logged and never stops another. A failing weekly plugin job does not trigger the
  hour-later retry of the weekly batch, so a broken plugin cannot make the backup run every hour.
- `run` jobs run every few minutes: they must stay small (a query or two), within the platform's
  CPU limit. No daily tier until a second real use needs one.

## Consequences

- Any adapter that calls `runJobs` runs plugin jobs; no new timer.
- `@pagewell/plugin-sdk/testing` gets `job(name)` to run one in a test.
