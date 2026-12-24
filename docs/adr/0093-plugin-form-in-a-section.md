# 0093 A plugin's visitor form in a page section

- Status: proposed
- Date: 2026-12-23

## Context

A plugin's form shows only on the page of one of its items (ADR 0087). A tip form or a general enquiry belongs on a
normal page, such as "Contact", where the owner or the AI places sections. A section's template gets only escaped
data, so a plugin cannot print a form there.

## Options

1. A field of the block's loader (ADR 0047) that core reads as a form: hides a new power in free data.
2. A core section kind "plugin form" with the name of a form: the owner must know names, and it has no words.
3. `form` on the plugin's block: returns the view of ADR 0087, core draws it.

## Decision

Option 3.

- `PluginBlock.form({ data, locale, settings })` returns a `PluginFormView` or `null`. It reads nothing.
- Core draws it as the section's `formHtml`, with the trap field, the bot check and `/forms.js`, and it posts only to a
  form of the same plugin. What a loader returns can never set `formHtml`.
- **It follows the settings by itself:** a form that `enabledBy` closed is not drawn, and a field that
  `fieldsEnabledBy` switched off is left out. The page never asks for what core would refuse (ADR 0089).
- A `form` that throws, or names no form of the plugin, leaves the section without a form and writes a log line.
- The AI's design tools say that the section has `formHtml`.

## Consequences

- A theme's own `section-<kind>.html` must print `{{formHtml}}`, or visitors see no form.
- Visitor photos (ADR 0051) were not drawn at first; ADR 0098 adds them.
- An item page's form (ADR 0087) does not follow the settings by itself yet; its `view` has to.
