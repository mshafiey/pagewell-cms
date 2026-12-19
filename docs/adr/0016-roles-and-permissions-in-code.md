# 0016 Roles and permissions live in code

- Status: proposed
- Date: 2026-12-19

## Context

Services must check who may do what, and the AI must stay on drafts (ADR 0007). The
baseline migration keeps the `roles` rows (id, name, rank) but has no table that maps roles
to permissions (ADR 0015). Plugins need their own permissions, and a plugin must not be able
to hand the AI a live or destructive action by choosing a clever name.

## Options

1. Permissions as rows an owner edits: flexible, but a bad row can widen the AI, and every
   check costs a query.
2. Permissions as code: a fixed map per built-in role, checked without a query; plugins
   register theirs at startup with the roles that get them.

## Decision

- Option 2. Permissions are `resource:action` strings. `CORE_PERMISSIONS` and `BUILTIN_ROLES`
  (owner, admin, editor, author, ai_assistant) are code; a test checks the role ids and ranks
  against the baseline rows. Nobody grants a role ranked above their own.
- Services call `requirePermission(actor, permission)` first; `can` answers without throwing.
- **AI-safe allow-list:** a permission may reach the AI only if its action is `read`,
  `create`, `edit`, `edit_own` or ends in `_draft`, the action has no `publish`, `delete`,
  `remove`, `trash` or `purge` in it, and the resource is not `settings`, `users`, `roles`,
  `plugins`, `audit` or `messages`.
- An AI actor gets a permission only if both its user's role and `ai_assistant` have it, so
  the AI never has more power than the person it acts for.
- Changing a live post or page goes through `requireLiveRight`: the AI is always refused,
  with a message that says it changes drafts only and what to do instead.
- `registerPermissions` runs once per plugin at startup. It refuses a core resource, a name
  registered twice, and a grant of a non-AI-safe permission to `ai_assistant`. The registry is
  module state: one plugin set per process.

## Consequences

- No query per check, and no stored data can widen the AI.
- Custom roles need a new ADR (and probably a table) when a real site asks for them.
- Two sites with different plugin sets cannot share one process; revisit if an adapter
  hosts several sites at once.
