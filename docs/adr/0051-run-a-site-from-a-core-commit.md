# 0051 Run a site from a pinned core commit

- Status: proposed
- Date: 2026-12-20

## Context

A business repo (a news or gallery site) pins the core to one commit of `main` with git
dependencies (`github:…#<sha>&path:/packages/<name>`) until the core is on npm. Tests and
typecheck work on the TypeScript source (`@pagewell/source` condition). A running site does not:
git holds no `dist/`, the packages' `import` exports point at `dist/`, and Node does not run `.ts`
files from `node_modules`. `pagewell dev` also serves the built admin app (`@pagewell/admin`).

## Options

1. A `prepare` script in each published package, so pnpm builds a git dependency when it installs
   it. pnpm prepares each `path:` package on its own: a full core install and build once per
   package (about 12), the Angular admin build each time, and lifecycle scripts of git dependencies
   must be allowed by the business repo's build policy. Slow and fragile for every install.
2. Commit `dist/`, or push built files to a branch or a tag: a release in another form. Releases
   run only in GitHub Actions and the maintainer makes them.
3. A local checkout of the pinned commit, built with the core's own commands, linked into the
   business workspace with `link:`. No core change; the same commit everywhere; one build.

## Decision

Option 3. Core packages stay as they are (no `prepare`, no committed build).

- The business repo keeps the core commit in one place and checks it out into a git-ignored
  folder (`.core/`): `git init .core && git -C .core fetch --depth=1 <core repo> <sha> &&
  git -C .core checkout FETCH_HEAD`, then `pnpm -C .core install --frozen-lockfile && pnpm -C
  .core build`.
- Its `pnpm-workspace.yaml` catalog points every `@pagewell/*` package at
  `link:./.core/packages/<name>`. Linked packages bring their own dependencies from the core's
  install, so no `overrides` and no `blockExoticSubdeps` are needed.
- A site package (`pagewell.config.ts`, `"dev": "pagewell dev"`) depends on `@pagewell/cli`,
  `adapter-node`, `server`, `assets` and `core` from the catalog, and on the repo's plugins.
- The repo's own plugins need a build too (`tsc` to `dist/`, `import` export to it, the
  `@pagewell/source` condition kept for tests): Node runs a `.ts` config but not `.ts` imports
  that end in `.js`.
- Updating the core = change the commit, run the checkout and build again, `pnpm install`,
  `pnpm check`.

## Consequences

- Proved on a business repo: `pnpm install`, then `pagewell dev` serves the home page and
  `/admin` from a pinned commit, and the repo's tests pass on the same build.
- A fresh clone needs the core step before `pnpm install`; CI needs read access to the core
  repo while it is private.
- When the core is on npm, the catalog uses version ranges and the `.core/` step goes away.
