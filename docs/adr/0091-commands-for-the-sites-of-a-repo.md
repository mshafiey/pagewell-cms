# 0091 Commands for the sites of a repo

- Status: proposed
- Date: 2026-12-23

## Context

A repo can put several sites online (ADR 0090). Making a site by hand takes many steps on GitHub, and a wrong one saves a
token where other branches can read it.

## Options

1. A page in the docs with the steps.
2. A workflow that makes the Environment: it needs a token with rights on the whole repo, saved in the repo.
3. A command on the owner's computer that uses their own `gh`.

## Decision

Option 3: `pagewell site add <name>`, `list`, `deploy <name>` or `--all`, and `login <name>`.

- `add` looks before it changes anything: a private repo, `gh` signed in as its owner, a new name, and a token that opens
  one account with every part readable. Then it shows the address and the account, and asks.
- The token is typed hidden, goes to `gh` through stdin, and is in no argument, file or message. The Environment allows
  only `main` before the token is in it. The command needs a terminal, so an AI agent cannot answer for the person.
- An Environment that `site add` did not make is never changed. It marks its own with `(unfinished)` first, so it can go on
  after an error.
- Deploys run in the workflow "go live", never from the computer: one path, with its guards.
- `deploy --all` goes one by one and stops at the first error.
- The name is only a name. What kind of site it is comes from the plugins of the repo: a repo makes its own kind only.
- The sites are the Environments with the variable `PAGEWELL_SITE`. There is no other list.

## Consequences

- One command makes a site. It needs a computer; a site alone in its repo still goes online from a phone.
- An error after the token was saved leaves a site that `site deploy` and `site login` finish.
- Removing a site, a new token and an own domain are not commands yet.
