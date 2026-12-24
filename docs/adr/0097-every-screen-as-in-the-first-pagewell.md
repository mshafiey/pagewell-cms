# 0097 Every screen as in the first Pagewell

- Status: proposed
- Date: 2026-12-24
- Changes: [0095](0095-the-screens-of-the-first-pagewell.md) (its list of screens that stay as they were)

## Context

ADR 0095 brought most screens of the first Pagewell over and left some in the new admin's own form: the account, the
settings, the apps, the sample site and the first setup. Owners of the first version met two kinds of screens in one admin.

## Options

1. Keep the new form of these screens.
2. Give each screen the first Pagewell had its layout, words and steps back.

## Decision

Option 2. A screen of the first Pagewell looks and works as it did there: same cards, same words, same questions before a
delete. The rules of ADR 0095 hold: `pw-kit`, `shared/ui`, and the newer rule wins where the older screen was weaker.

What this core can do and the first Pagewell could not stays, in a card or a row of the same form: recovery codes, a sign-in
name without an email, a note when the last sign-in is too long ago, the warning before unsaved words are lost, what AI may
read, app settings.

Screens for one kind of business do not come to core. They belong in a plugin.

## Consequences

- An owner finds everything where the first Pagewell had it.
- `base.css` serves only the screens the first Pagewell did not have.
