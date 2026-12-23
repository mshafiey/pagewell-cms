# 0087 A plugin's visitor form on its item page

- Status: accepted
- Date: 2026-12-23

## Context

A plugin can take visitors' entries (ADR 0030), but nothing draws its form on a page. An item page's
template gets only escaped data: a field ending in `Html` is dropped, so a plugin cannot print a form,
and it should not have to rebuild the trap field, the bot check and the sending script. A gallery needs an
enquiry form on a work's page, and core's own forms (contact, newsletter) are drawn by the server.

## Options

1. The plugin prints its own form markup: raw HTML from plugin data, against ADR 0009 and ADR 0042.
2. The item view describes the form as data; core draws it with the parts of its own forms.
3. A plugin section (block) kind for forms: an owner must place it on every work by hand.

## Decision

Option 2, for item pages.

- `ItemView.form` (`PluginFormView`): the `name` of one of the plugin's `forms.public`, up to 20 inputs
  (`text`, `email`, `tel`, `textarea`, `choice`, `check`), fixed `hidden` values, and the button, thanks
  and error words in the page's language.
- Core draws it as `item.formHtml`: every text escaped, the hidden `website` trap, the bot check key (or
  the "not set up" words), and `/forms.js`. It posts to `/api/public/plugins/<id>/forms/<name>`, always the
  plugin's own form; a name the plugin has no form of, or a wrong input name, draws no form.
- `/forms.js` sends `{ fields, captchaToken, website }`: each input, an empty one left out, a ticked box as
  `true`. It sends a plugin form only to a plugin form path. The form route keeps every guard.
- An input is named `field-<key>` and carries its key in `data-field`; `/forms.js` builds `fields` from
  `data-field` and reads the trap from its own box. So a field key like `website`, `reset` or `action` never
  stands for the trap field or shadows a member of the form, and plugins keep their own field keys.
- Photos with a form (ADR 0051) are not drawn.

## Consequences

- A plugin puts its form on its item pages with no markup of its own; the theme may restyle it.
- The AI's theme tool says that an item page prints `{{item.formHtml}}`.
- Forms in plugin sections (block loaders) and visitor photos can follow the same way when a site needs them.
