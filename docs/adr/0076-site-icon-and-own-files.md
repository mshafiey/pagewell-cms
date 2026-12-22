# 0076 The site's icon and its own files

- Status: accepted
- Date: 2026-12-22

## Context

Every page links `/favicon.svg`, but nothing shipped that file and the server did not serve it: a 404 on
every site. Also, `pagewell dev` served the project's `assets/` folder _instead of_ `@pagewell/assets`,
while `pagewell build` copies the project's files _over_ it. A project with one picture of its own lost
the page scripts and fonts in dev, and had to copy them.

## Options

For the icon:

1. No link in the page: browsers then ask for `/favicon.ico`, another 404, and a site could not have an
   icon of its own without more code.
2. The brand's logo as the icon: a logo is often a wide photo that nobody can read at 16 pixels.
3. A small neutral icon in `@pagewell/assets` that a project can replace with its own file.

## Decision

- Option 3. `@pagewell/assets` has `favicon.svg`, a plain grey mark of about 250 bytes. ADR 0066 keeps
  photos out of the core because of their size and licence; neither applies to this file.
- `serveStatic` serves `/favicon.svg` next to the page scripts.
- `dev` follows the same rule as `build`: a file in the project's `assets/` wins, every other file comes
  from `@pagewell/assets`. `assetsDir` of the Node adapter takes several folders for this.

## Consequences

- A site sets its icon by adding `assets/favicon.svg`. It is a project file, not a setting: neither the
  admin nor the AI can change it.
- A project no longer copies the scripts and fonts; an old copy still works, but hides newer versions of
  those files, so it should be deleted.
