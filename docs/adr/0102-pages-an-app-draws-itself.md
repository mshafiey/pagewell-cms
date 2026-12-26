# 0102 Pages an app draws itself, inside the admin

- Status: accepted
- Date: 2026-12-25

## Context

The schema screens (ADR 0036) draw simple forms. A business with richer content (a list of photos with words for each, a
text per language) cannot use them, so its site served pages of its own beside the admin. Those had their own menu and a copy
of the admin's look: when a person opened them, the menu and the style changed.

ADR 0036 refused plugin code in the admin because it runs with the person's session. A page beside the admin on the same
address has the same session, so refusing it here protects nothing.

## Options

1. More kinds of inputs for the schema screens: useful, but never enough for every business.
2. The app's page in an `<iframe>`: a second document, with its own scrolling, focus and look.
3. The admin's frame stays, and a script of the app draws the middle.

## Decision

Option 3.

- `ctx.admin.page({ name, label, icon, group, script, style?, phone?, create? })` adds a page at `/apps/<plugin>/<name>`, with a
  line in the menu ("content" or "site"). It replaces `ctx.admin.extension`, which nothing used. A page with the name of a schema
  screen takes that screen's place; the screen's routes, its trash and its rights stay as they are.
- `script` exports `open(host, call)` (`OpenAdminPage`). `call` has the address, `go()`, `keep()` for the id of a new item, and the tab's title. The page can say that it
  holds unsaved words, and a plain link to another screen changes only the middle.
- The files are in the site's own `assets/app-pages/<plugin>/`, served at `/app-pages/…` on the admin's address only. The names are
  checked and are never a full address, so neither a setting nor the AI can bring in a script. The CSP of the admin does not change.
- The look comes from the admin: its styles for plain elements and its CSS variables (`--surface`, `--primary`, `--border`, …).
- On a phone, up to two pages with `phone` take the place of "Posts" and "Edit" in the bar, and `create` names what the + button adds.

## Consequences

- An app page runs with the session of the person who has it open. It is code of a plugin the site's owner installed, like the
  plugin's code on the server. The admin API still checks every right.
- A site without such an app has the same menu and the same phone bar as before.
- The CSS variables the README names are now part of what plugins may use, so a change of a name needs a changeset.
- A page can take the place of a form inbox too (update): with the inbox's name it gets the line in the menu, and only people with the
  inbox's permission see it. The inbox's routes and its ready screen (`/apps/<plugin>/inbox/<form>`) stay, so an old link still works.
- Printing any screen of the admin prints only what is in the middle, always in light colours (update). So an app's page can be a paper,
  such as an invoice, and the browser makes the PDF.
