# 0005 SQLite dialect only in v1

- Status: proposed
- Date: 2026-12-19

## Context

The tables use Drizzle's SQLite dialect. Search uses FTS5; some queries use `json_each`;
writes use all-or-nothing batches (D1 runs a batch as one transaction) with a guard trick
to roll back. Postgres would need a second schema, another search and another batch model.

## Options

1. **SQLite only** (Node SQLite file, D1 on Cloudflare).
2. SQLite + Postgres from the start.
3. A query layer that hides the dialect.

## Decision

- v1 supports the SQLite dialect only. The `Db` port is a Drizzle SQLite database plus an
  all-or-nothing `batch`.
- The Node driver must support FTS5 and all-or-nothing batches without a native build;
  a spike chooses the driver and its result is recorded in an ADR.
- The schema starts from **one new baseline migration**; migrations of the earlier
  codebase are a source only.
- Postgres is reconsidered only with a real user and a written ADR.

## Consequences

- One schema, one search, one set of tests. Fits small business sites.
- Hosts without a writable disk need the Cloudflare adapter or a remote SQLite (later).
