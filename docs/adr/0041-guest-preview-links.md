# 0041 Guest preview links

- Status: proposed
- Date: 2026-12-20

## Context

ADR 0008 says visitors never see drafts: previews are served by the admin app, behind a session. A site
owner often needs one more person to check a page before it goes live (an artist checks the page of
their artwork, a client checks a text), and that person has no account. Making them an account to look
at one page is too much, and giving them the owner's password is worse.

## Options

1. Keep the rule: the owner makes the guest an account. Heavy, and the account sees every draft.
2. A signed token, like the theme preview link: no table, but it cannot be revoked or listed, and a
   leaked server secret opens every draft.
3. A stored secret per link, hashed, for one draft, with an end date, revoke and a list.

## Decision

Option 3. This is a **deliberate, narrow exception** to ADR 0008: a person who holds a secret link may
see **one** draft, read-only, drawn like its public page. Nothing else about the rule changes.

- **What.** One link = one draft post or page (status `draft` or `in_review`, not in the trash) in one
  language. Plugin items have no public page in core yet, so they have no guest link either; they get
  one when they get a page.
- **Who makes it.** A signed-in person with edit rights on that draft (`posts:edit`, or
  `posts:edit_own` on their own post; `pages:edit`). Create and revoke are audited
  (`preview_link.create`, `preview_link.revoke`), without the secret.
- **Not the AI.** The AI makes drafts; the owner decides who sees them. The services refuse an AI actor
  for create, list and revoke, and MCP has no tool for them (decided: the AI does not list links either).
- **Secret.** 32 random bytes from WebCrypto, base64url (43 characters, 256 bits). Only its SHA-256 is
  stored; the address is in the create answer once and cannot be read again.
- **Lifetime.** 7 days unless the person chooses 1 to 30. Revoke ends it at once. Scheduling or
  publishing the draft deletes its links for good (moving it back to draft does not bring them back).
  Trashed or deleted drafts are not found. The page shows the draft as it is at view time.
  The link is written in one batch with a guard on the draft's status and `updated_at` as read, so a
  share that a publish or schedule overtook writes nothing and is refused.
- **Where.** `GET /preview/draft/<token>` on the admin app, next to the theme preview link. The public
  app and `@pagewell/core/public` do not change: they still read published rows only. The rest of the
  page (theme, menus, texts, lists) is the live site, never the site preview.
- **Input.** Only the token, checked with Zod (43 base64url characters) before any query.

## Threat model

| Threat                 | How it is handled                                                                                                                                               |
| ---------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Forwarded link         | Accepted risk, shown in the admin ("anyone with the link"). It shows one draft only, ends by date, and the owner can revoke it from the list.                   |
| Leaked database        | Only SHA-256 hashes are stored; 256 random bits cannot be found from the hash.                                                                                  |
| Guessing               | 256-bit secrets; the route counts on the per-address `open` rate limit; a malformed token costs no query.                                                       |
| Telling failures apart | Wrong, malformed, ended, revoked, published and deleted all answer the same plain `404 Not found`.                                                              |
| Caching                | `Cache-Control: private, no-store`; the admin app never uses the page cache, so `caches.default` and other layers never store it.                               |
| Search engines         | `X-Robots-Tag: noindex, nofollow` and `<meta name="robots" content="noindex">`; drafts never reach sitemaps, feeds, search or lists (live reads).               |
| Referrer leaks         | `Referrer-Policy: no-referrer`, so links in the draft never send its address on.                                                                                |
| Scripts in the page    | The theme preview's CSP with `sandbox`: no script runs, and no one can frame it.                                                                                |
| Logs                   | The route logs neither the token nor draft text; refused requests log `/preview/draft/:token`. A host's own access log may keep addresses, as for upload links. |
| The AI sharing drafts  | No MCP tool; the services refuse an AI actor.                                                                                                                   |

## Consequences

- One new table, `preview_links` (migration `0003_preview_links`); ended links are dropped when a new
  link is made.
- A view costs one link query, two draft queries and the live site's own reads (7 in the test).
- The admin page editor shows "Share preview link" for a page that is not live. Posts get it when the
  admin has a post editor.
