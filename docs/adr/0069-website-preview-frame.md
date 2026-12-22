# 0069 The website preview in the admin is a frame without scripts

- Status: accepted
- Date: 2026-12-22

## Context

The site preview (ADR 0021) had an API and AI tools, but no screen: the AI's `editorUrl` opened Home, and
only the page screen could apply. A person must see the drawn page before Apply. That page holds theme
templates the AI may have written, so nothing in it may run in the admin.

## Options

1. A frame with an empty `sandbox`: strictest, but the page has no origin, so the theme's fonts are
   refused and the admin cannot stop a click on a link, which then opens the live site in the frame.
2. A frame with `sandbox="allow-same-origin"` and no `allow-scripts`.
3. A signed link in a new tab, like the theme preview: the changes and the page are never side by side.

## Decision

Option 2. The HTML goes into `srcdoc`. No script runs: the sandbox refuses it, and so do the page's own
policy (`script-src 'none'`); the admin's policy refuses inline scripts as well. Forms and new windows are refused too. The preview's
links take no clicks, and the admin stops the keyboard's. `allow-scripts` must never be added next to `allow-same-origin`: together they
undo the sandbox.

The screen at `/admin/edit` shows what changed and the preview, and offers undo, redo, throw away, keep
mine, Apply and go back. It names the newest step the person saw, so a later change is never applied
unseen. Editing a section by hand in the preview comes later; the AI and the page screen make changes.

## Consequences

- The AI's `editorUrl` opens the right screen.
- After each answer the screen reads the preview again, so it never shows an old state after a refusal; a
  page that cannot be drawn leaves the frame empty.
