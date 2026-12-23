# 0094 The look of the admin

- Status: proposed
- Date: 2026-12-23

## Context

The admin had a plain look: a row of links on top, thin borders, the font of the computer. The first Pagewell, the closed
version before this core, has a finished design that its owners know: a floating menu on the left with groups and icons, a
floating menu below on a phone, white panels on a soft blue glow, and violet for everything that is about AI.

## Options

1. Keep the plain look.
2. Bring the design with its tools: Tailwind and the Angular CDK, and rewrite every template with utility classes.
3. Bring the design as plain CSS: its colours, sizes and font as variables, and the few global classes the screens
   already use (`card`, `field`, `row`, …) drawn with them.

## Decision

Option 3.

- `src/styles.css` has the variables for light and dark, and the look of every bare element inside `:where()`, so the
  styles of a component win without tricks.
- Sheet and account menu are the browser's own `<dialog>` and `popover`: focus, Escape and a click outside work without a
  library.
- `data-theme` on `<html>` chooses light or dark. The browser remembers the choice; before one, the computer's setting counts.
- The font Geist comes from the site's own `/fonts/`, which every adapter already serves. No request leaves the site.
- `shell/nav.ts` is the one list of the menu, for a computer and for "More" on a phone. The screens, inboxes and settings
  of the apps that are on join it.
- Violet marks AI things only.

## Consequences

- Every screen got the look at once, with no new package.
- The home screen and the menu ask the server for a few numbers more. Each one may fail alone, and the screen still works.
- A new screen uses the global classes and `shared/` (icon, tile, empty state, filter buttons) before it writes its own CSS.
