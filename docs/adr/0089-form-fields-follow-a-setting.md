# 0089 A form field follows a plugin setting

- Status: proposed
- Date: 2026-12-23

## Context

`enabledBy` (ADR 0043) opens or closes a whole visitor form. A form's fields are fixed by its schema, so a
setting like "ask for the email" could only change what a page draws: core still stored a name or an email
that a visitor sent while the setting was off. A site must not keep personal data its owner chose not to ask for.

## Options

1. Pass the settings to the form's schema: core could not check it at start, and reading old entries would
   depend on today's settings.
2. A declarative `fieldsEnabledBy: { email: "askEmail" }`; an entry with a switched-off field is refused.
3. The same, but the field is dropped in silence: the visitor believes the site has their email.

## Decision

Option 2.

- Each value names a field of the plugin's `settings` whose default is a boolean; the start fails otherwise.
  Only optional fields can be named (a type rule): a required one would close the form.
- Core looks at the fields as they were sent, before the plugin's schema, and answers a validation error that
  names the field. Nothing is stored. The settings query is the one that already checks the form's switch.
- A change of the setting counts on the next entry. Entries stored before keep their data and stay readable.

## Consequences

- A plugin keeps no personal data that its settings switch off, with no route code.
- A page that draws the form must leave a switched-off input out, or the visitor gets the error when they fill it in.
