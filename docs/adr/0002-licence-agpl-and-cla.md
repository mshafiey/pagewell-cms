# 0002 Licence AGPL-3.0 with a CLA

- Status: proposed
- Date: 2026-12-19

## Context

The core is open source. The owner's private projects built on core install it from npm. Outside contributions must not stop the owner from
using the code in private or commercial work or offering another licence later.

## Options

1. MIT: simplest, but anyone may run a changed core as a service without sharing changes.
2. AGPL-3.0 without a CLA: contributions stay AGPL only; the owner could not relicense them.
3. **AGPL-3.0 with a CLA**.

## Decision

- All packages: `AGPL-3.0-only`, so moving to a future AGPL version needs an explicit
  decision. Full text in `LICENSE` at the root and in every published package.
- Every outside contributor signs an individual CLA once (CLA Assistant, hosted). The CLA
  lets the owner use contributions anywhere and relicense them. No merge without it.
- Bots (Dependabot, release bot) are allow-listed.
- `CONTRIBUTING.md` explains in plain words what AGPL asks of users who change core and
  run it for others, and what the project expects for plugins (grey area, stated as the
  project's reading, not as legal advice).

## Consequences

- Some companies avoid AGPL; this trade-off is acceptable for the project at this stage.
- A commercial licence can be added later without asking contributors again.
- CLA adds friction for first-time contributors; the bot keeps it to one click.
