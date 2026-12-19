# 0001 Record decisions as ADRs

- Status: proposed
- Date: 2026-12-19

## Context

pagewell-cms is public. Readers and contributors must see why the code looks as it does.
The earlier private codebase this project grew from had over a hundred ADRs; many were about
one site or one build step, and some were replaced several times.

## Decision

- Every lasting design choice gets a short ADR in `docs/adr/NNNN-kebab-title.md`.
- Template: Status, Date, Context, Options, Decision, Consequences. One page at most.
- Status: `proposed` → `accepted` (owner merges) → `replaced by NNNN`. Numbers are never reused.
- An accepted ADR is not re-discussed; a change is a new ADR that replaces it.
- A PR that makes a design choice adds the ADR in the same PR, or a docs-only PR first.
- ADRs are generic: no customer names, no build-step numbers, no ADR numbers from
  outside this repo.

## Consequences

- Small, readable history of choices; a good entry point for reviewers.
- Cost: a few minutes per decision. Bug fixes and small refactors need no ADR.
