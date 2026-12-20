# 0047 Post drafts from plugins

- Status: proposed
- Date: 2026-12-20

## Context

A business plugin often turns its own data into an article: a news desk makes a post draft from a
reader's tip, a gallery from an exhibition note. News items are core posts (with categories, feeds,
search and the review flow), not plugin items. `createPost` took the full `Deps`, plugin code gets
`PluginDeps` without the server secret (ADR 0029), and the SDK exported no post service. The AI
writes drafts only (ADR 0007).

## Options

1. Plugins write post rows themselves: skips slugs, media checks, audit and hooks; a red-line risk.
2. Plugins call `createPost` as is: needs the secret-bearing `Deps` and a rich-text body built by hand.
3. A small core service for plugins on top of `createPost`.

## Decision

Option 3: `createPostDraft(deps, actor, input)` in `@pagewell/core/plugins` and the SDK.

- `createPost` takes `SecretFreeDeps` (it never needed the secret), so plugin deps are enough.
- The input (`PluginPostDraftSchema`, strict) has `categoryId`, `tagIds`, `coverMediaId` and
  translations with `title`, optional `slug` and `summary`, and either `body` (rich text, checked by
  the rich-text schema) or `bodyText` (plain text: blank lines part paragraphs, line breaks kept,
  markup stays text). No `status`, no publish time: the post is always a draft.
- The same rights and checks as any post: the actor needs `posts:create`, media ids must exist,
  slugs are unique, the save is audited and the hooks run. A slug made from the title that is taken
  gets a short ending; a slug the plugin chose that is taken is a conflict.
- A plugin's MCP tool may call it (the AI has `posts:create`, drafts only); publishing stays a person's
  step in the admin.

## Consequences

- A tips inbox can make a draft in one call and store the post id with the tip.
- Photos a visitor sent stay in the plugin's own storage; moving one into the media library for a
  cover is a separate step (visitor uploads).
