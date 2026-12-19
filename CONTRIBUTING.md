# Contributing to Pagewell

Thank you for helping. This repo is kept small, planned and readable, so every change follows
the same few rules.

## Before you write code

- **Start with an issue** for anything bigger than a typo. Say what problem you want to solve.
- **A design choice needs an ADR.** If your change decides how something works (a new port, a
  new package, a new rule), add a short record in `docs/adr/` (copy `0000-template.md`).
  It can come in the same PR or in a docs-only PR first. Accepted ADRs are not re-discussed;
  a change is a new ADR that replaces the old one.
- **New dependencies** need an issue first. We prefer a few lines of our own code over a package.
- **Business-specific features** (for example news sections or a gallery) belong in a plugin,
  not in core. If core lacks an extension point for your plugin, open an issue for that.

## Making the change

1. Fork the repo and branch from `main`.
2. Keep **one topic per PR**: a feature, a fix, or a refactor; never two. Aim for under 400
   changed lines.
3. Run the checks before you push:

   ```sh
   pnpm install
   pnpm check   # typecheck + lint + tests
   ```

4. Add tests for new behavior: one behavior per test, names written as sentences.
5. If you changed a published package, add a changeset: `pnpm changeset`.

Code style is in `AGENTS.md` (it is written for AI tools, and it is just as useful for people).

## Pull request title

The PR is squash-merged, so its title becomes the commit message on `main`. Use
[Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):

```
<type>(<scope>): <summary in imperative, lower case, no period>
```

- Types: `feat`, `fix`, `docs`, `refactor`, `perf`, `test`, `build`, `ci`, `chore`, `revert`.
- Scope: the package short name (`core`, `render`, `mcp`, `adapter-node`, …) or `repo`.
- Breaking change: `!` after the scope, and a `BREAKING CHANGE:` line in the description.

Good: `feat(core): add all-or-nothing batch to the Db port`.
Not good: `update stuff`, `WIP`, `fix: fixed the bug.`

Commits inside your branch can be free-form.

## Contributor License Agreement (CLA)

Before your first PR can be merged, you sign the [CLA](CLA.md) once. A bot comments on your PR
with a link; signing takes one click.

Why we ask for it: Pagewell is licensed under AGPL-3.0. The CLA lets the project use your
contribution in other ways too, for example under a commercial licence later, without asking
every contributor again.

## What AGPL means for you

This is the project's reading, not legal advice:

- You may use Pagewell for free, also commercially.
- If you change the core and let other people use it over a network, you must offer them the
  source of your changed version under AGPL-3.0.
- A plugin that only uses the public plugin API is, in our reading, a separate work. If you
  are unsure for your case, ask a lawyer.

## AI-assisted contributions

Welcome. The person who opens the PR is responsible for every line in it. Do not paste code
whose licence you do not know, and do not include secrets, personal data or real customer
content. AI-written PRs follow exactly the same rules as any other PR.

## Review

The maintainer reviews every PR. Required checks must be green, conversations resolved and the
CLA signed before merge.
