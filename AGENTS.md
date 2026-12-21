# Instructions for AI coding agents

Pagewell is an MCP-first headless CMS core, published as `@pagewell/*` npm packages.
The core has no platform code; adapters run it on Node or Cloudflare Workers.
Status: early. The design is written; packages are being built one at a time.

Report a big change, a blocker or a need you cannot solve here as an issue for the maintainers.

## Read first

1. `docs/architecture.md`: layers, ports, request flows.
2. `docs/adr/README.md`: the list of decisions. Read only the ADRs your task touches.
3. The `README.md` of the package you change.

## Red lines (never break)

1. **AI writes drafts only.** MCP tools create and edit drafts; they never publish,
   unpublish, delete or change settings. The check lives in the services (ADR 0007).
2. **Public pages read published rows only**, through `@pagewell/core/public` (ADR 0008).
3. **Validate all input with Zod** from `@pagewell/schemas`. No `any`. Never store or render
   raw user HTML (ADR 0009).
4. **RTL-safe styling only:** logical properties (`margin-inline-start`, `text-align: start`,
   Tailwind `ms-* me-* ps-* pe-*`). **No rule names a language code**; ask the site's locale
   list (ADR 0010).
5. **No platform code in core:** packages below `server` import no `node:*`, no Worker type
   and no adapter. They talk to the outside through ports (ADR 0004).
6. **Released migrations are immutable.** Add a new migration instead (ADR 0011).
7. **Never read or print secrets:** `.env*`, `.dev.vars*`, keys, certificates, the local
   database. A hook blocks it; do not try to work around it (SECURITY.md).
8. **No new dependency** without an issue that the maintainer accepted.
9. **No business-type code in core** (news, gallery, …). It belongs in a plugin.
10. **No customer names, personal data or real site content** anywhere: code, tests,
    fixtures, docs, commit messages.

## Commands

| Command              | What it does                                              |
| -------------------- | --------------------------------------------------------- |
| `pnpm install`       | Install dependencies (pnpm version from `packageManager`) |
| `pnpm check`         | Typecheck + lint + tests. Run after every change          |
| `pnpm check:changed` | The same, only for packages changed against `origin/main` |
| `pnpm build`         | Build all packages                                        |
| `pnpm test`          | Unit tests (Vitest)                                       |
| `pnpm format`        | Format with Biome                                         |
| `pnpm changeset`     | Add a changeset for a published package change            |

Ask the person before: adding or removing a dependency, committing, pushing, or any `gh`
command. Never publish to npm; releases run only in GitHub Actions.

## Done means

- `pnpm check` is green and new code has tests.
- A changeset exists if a published package changed.
- An ADR exists if a decision was made (`docs/adr/0000-template.md`, next free number).
- **The AI knows about it.** Anything new (block, field, content type, setting, form, theme,
  route the owner uses) is visible to the AI through the MCP tools and the guides in
  `@pagewell/knowledge`. Update them in the same PR, or say in the PR why the AI needs nothing.
- **SEO stays on.** Every public plugin page passes `checkSeo` in its tests; new page data that
  search engines read is shown to the AI by `check_seo` or `get_site_info` part `seo`.
- The PR follows `CONTRIBUTING.md`: one topic, Conventional Commit title, template filled in.

## Code style

- Small units: functions under ~40 lines, files under ~250 lines, nesting at most 3.
- Names say what: `listPublishedPosts(db, locale)`, not `getData2`.
- Types come from schemas: `type Post = z.infer<typeof PostSchema>`.
- Errors: `throw new AppError("not_found", "Post not found")`. No stack traces or SQL in replies.
- Comments say why, not what. No dead code, no commented-out blocks.
- Named exports only; internals in `src/internal/`; each package has an explicit `exports` map.
- Tests: one behavior per test, names as sentences; text features test one RTL and one LTR locale.

## Context discipline

- Use search (Grep, Glob) before reading. Read only the files the task needs.
- Read large files in parts. Keep command output short (pipe through `tail`).
- Do not read `node_modules`, `dist`, `coverage` or the lockfile.
