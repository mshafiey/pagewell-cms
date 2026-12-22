# 0028 The admin app: how it is built and served

- Status: proposed
- Date: 2026-12-20

## Context

`@pagewell/admin` is the admin panel: an Angular app that talks only HTTP to the admin API
(architecture, layer "Admin UI"). It ships prebuilt, so a site needs no Angular toolchain.
Open points: the TypeScript version (the Angular compiler lags the repo's TypeScript), styling
tools, how an adapter finds and serves the files, the page's CSP, and how E2E tests run.

## Options

1. Styling: Tailwind (as before, two more dependencies) or plain CSS with a few global classes.
2. HTTP: Angular's `HttpClient` with RxJS streams, or a small `fetch` client with promises.
3. Serving: each adapter copies the files to its own asset folder, or reads them from the
   installed `@pagewell/admin` package.

## Decision

- Angular 22.2 (the version already proven in production), built with the Angular CLI
  (`@angular/build`), zoneless, standalone components, lazy routes, `baseHref` `/admin/`.
  The admin package pins TypeScript 6.0 for the Angular compiler; the rest of the repo keeps
  TypeScript 7. Root `typecheck` and `build` run the admin's own scripts after `tsc -b`.
- All Angular packages are dev dependencies: the published package holds only `dist/`.
- Plain CSS: one global stylesheet with tokens and a few classes, component styles for layout,
  logical properties only (ADR 0010). No Tailwind.
- One `fetch` client (`Api`) for the admin API: same origin, the session cookie, JSON. Its logic
  is unit-tested without a browser; screens are tested end to end.
- One-time link tokens are read from the URL fragment and removed from the address bar at once.
- `adapter-node` depends on `@pagewell/admin` and reads `dist/` of the installed package
  (`adminDir` option, `null` turns it off). It serves the hashed build files with a one-year
  immutable cache and `index.html` for every other `/admin/*` path with `no-cache` and a CSP:
  `script-src 'self'`, `connect-src 'self'`, `frame-ancestors 'none'`. Styles need
  `'unsafe-inline'` because Angular adds component styles as `<style>` elements.
- Captcha: the admin has no widget yet and sends a stand-in token, which only a site without a
  captcha accepts. A captcha widget is a later step.
- E2E: Node's test runner starts a real site on adapter-node with the built admin and drives
  Chromium through Playwright (`pnpm build && pnpm test:e2e`).

## Consequences

- The admin's initial bundle is about 230 KB raw (about 63 KB gzip); the Angular budget
  fails the build past 320 KB raw. `pnpm size` limits all admin JavaScript, also the screens that load on demand:
  150 KB gzip at first, now the `gzipBudget` in the admin's `package.json`. A screen that needs more raises it in its
  own PR.
- Upgrading Angular may also upgrade the admin's TypeScript; the core packages are not affected.
- A site in production with a captcha cannot sign in through the admin until the widget lands.
