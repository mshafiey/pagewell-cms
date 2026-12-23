# 0095 The screens of the first Pagewell in the admin

- Status: accepted
- Date: 2026-12-23
- Changes: [0094](0094-the-look-of-the-admin.md) (its choice against Tailwind and the Angular CDK) and
  [0074](0074-section-forms-from-the-block-schemas.md) (forms for sections in the admin)

## Context

ADR 0094 gave the admin the look of the first Pagewell, but its screens stayed new and small. Owners who know the first
version missed most of what they use every day: a website editor where they click on the page itself, the photo library with
search and "used in", a real writing page, icons and colours for categories, lists, the score of "Get found". The server
of this core already had nearly all that these screens need.

## Options

1. Grow the new screens until they match, one by one.
2. Bring the finished screens of the first Pagewell over, with the tools they are built on.

## Decision

Option 2. The screens are tested by their owners for months; writing them again gives new mistakes and another feel.

- `src/app/features/` and `src/app/shared/ui/` hold these screens. They reach the server through `core/api-client.ts`, a
  thin layer over the one `Api`.
- The admin uses Tailwind and the Angular CDK (dialogs, focus, overlays) for them, at build time and in the browser; nothing
  loads from another site.
- Two style layers live side by side: `base.css` (ADR 0094) and `kit.css`. A host with the class `pw-kit` marks a screen
  of the second kind, so the bare-element styles of the first do not reach into it.
- Screens the first Pagewell did not have stay as they were: apps, preview links, older versions of pages, webhook, the
  account, the first setup.
- Sections are edited with forms written by hand (`features/pages/block-forms*.ts`), not made from the schemas.
- Where the older screen was weaker, the newer rule won: a save names the version it started from, nothing is approved
  that the person did not see, discarding a draft asks first, and when somebody else signs in the page starts over.
- The editor's preview also draws hidden sections, greyed out. The live site and shared preview links never do.
- The tests of these screens came with them: `e2e/screens`, run by Playwright's own runner.

## Consequences

- The admin is about 2.6 times as large in all. The first screen is not: each screen loads its own part when it opens.
- A new block needs its form in the admin besides its schema; `new-section.logic.test.ts` says so when it is missing.
- There are two icon sets and two style layers until the remaining screens move to `pw-kit`.
