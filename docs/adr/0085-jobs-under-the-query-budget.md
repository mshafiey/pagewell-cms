# 0085 Every jobs run stays under the query budget

- Status: accepted
- Date: 2026-12-23

## Context

A Cloudflare Worker on the free plan may make 50 database queries per call. The adapter's timer calls
`runJobs` every few minutes, and each call is one Worker call. The frequent jobs (due posts, the search
index, the webhook) are each bounded. But once a week the same call also ran the whole weekly batch:
the backup (one select per table, about 25 queries), its own media and audit purges, the trash purge
(up to 12) and the same purges again. With due posts and old trash, one call made 61 queries, so on
Cloudflare the later jobs failed.

## Options

1. One weekly job per call, and only on a call whose core frequent jobs did nothing.
2. A call does either the frequent jobs or one weekly job. Scheduled posts could then wait 20 minutes
   or more once a week.
3. Count the queries of a call and stop at a budget. Every adapter's database would need a wrapper.

## Decision

Option 1.

- The weekly jobs form a round: core's (backup, trash, audit, media), then the plugins' (ADR 0033).
  A call runs at most one job of the round. `Kv` keeps the place (`jobs:weekly:step`) and, at the end
  of the round, the week's mark (`jobs:weekly`).
- A weekly job runs only when every core frequent job ran and answered 0 (nothing went live, nothing
  was indexed, nothing was sent). A failing frequent job counts as busy.
- A failing core weekly job ends the round; it starts again from the backup an hour later. A failing
  plugin job is logged and the round goes on (as before).
- The backup no longer purges media and audit rows itself: they are their own weekly jobs.
- A test in `@pagewell/server` runs a week with due posts and pages over one batch, old trash over one
  batch and a failing webhook, and checks every call stays under 50 queries.

## Consequences

- The weekly round takes about five quiet calls (about 25 minutes) instead of one.
- A site whose frequent jobs are never idle (a frequent job that always fails) makes no backup; the
  failure is in the log on every call.
- A new weekly job must fit in one call with an idle frequent tier: under about 30 queries.
