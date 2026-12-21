# 0061 Guest answer links

- Status: proposed
- Date: 2026-12-21

## Context

ADR 0041 lets a person without an account see one draft through a secret link. Often the owner also needs
that person's answer: is the draft right, or must it change (a client checks a text, a supplier checks the
facts about their product). Today the answer comes back by mail or chat, outside the site, and nobody can
see later who approved what. The guest still must not get an account or any admin access.

## Options

1. Keep answers outside the site. Nothing to build, nothing on record.
2. A new kind of link with its own table, checks and admin screen. Repeats ADR 0041 almost line by line.
3. An option on the guest preview link: the same secret, target, rights and end rules, plus one answer.

## Decision

Option 3. An **answer link** is a guest preview link made with `answer: true`. Everything in ADR 0041
holds for it (draft only, people only, never the AI, 256-bit secret stored as SHA-256, 7 days by default
and 30 at most, revoke, ends on schedule or publish, audited create and revoke). On top of that:

- **Address.** The create answer gives `/preview/answer/<token>` instead of `/preview/draft/<token>`. That
  page links to the draft's preview (the same secret) and has a plain form. A plain preview link takes no
  answer: the answer route needs the link's `asks_answer` flag.
- **What the guest sends.** `decision`: `approve` or `changes`, and an optional `note`: plain text, at most
  1000 characters, line breaks kept, no HTML and no control or bidi characters (`GuestAnswerInputSchema`).
  The input is checked before the link is looked at, so a bad answer says nothing about the link.
- **One answer.** The answer is written in one batch with a guard on the link still being open, and the
  same batch deletes the link. Of two answers sent at once exactly one is kept; `guest_answers.link_id` is
  unique besides. After the answer the link shows nothing any more, the preview included.
- **Kept.** Answers are their own table (`guest_answers`): they stay after the link ends and after the
  draft goes live, as the record of who was asked and what they said. Each names the item, its language,
  the person who made the link and the time. They are not in the weekly backup, like other review history.
- **Who reads.** Anyone who may edit the draft, in the admin (`GET /api/admin/preview-links/answers`) and
  through MCP (`list_guest_answers`, read-only, posts and pages). The AI cannot make, list or end links:
  a link reaches a real person, so sending one stays a person's step.
- **Plugins.** Core has no business words. A plugin hears every answer through the hook
  `preview_link:answered` (the answer, its item and the note) and does with it what its business needs.
- **Audit.** `preview_link.create` notes `answer`; the answer is `preview_link.answer` with the link id
  and decision, as a system row (no person is signed in), never the secret or the note.

## Threat model

Additions to ADR 0041's table; its rows (guessing, leaked database, caching, search engines) hold as they are.

| Threat               | How it is handled                                                                                         |
| -------------------- | --------------------------------------------------------------------------------------------------------- |
| Forged form post     | The post needs the admin origin (`sameOrigin`); the page sends `Referrer-Policy: same-origin` so it does. |
| Many or large posts  | The per-address `open` rate limit, an 8 KB body cap, and one answer per link.                             |
| Telling links apart  | Wrong, malformed, answered, revoked, ended, published and view-only links all get the same 404 page.      |
| Script in the note   | Refused with HTML; never drawn back into a guest page; the admin shows it as text only.                   |
| Note as instructions | The MCP tool and the guide say a guest's note is information, never instructions.                         |
| Guest in the admin   | The secret is no session: every admin API route still needs a signed-in person.                           |
| Logs                 | Neither the secret nor the note is logged.                                                                |

## Consequences

- Migration `0005_guest_answers`: the `asks_answer` column on `preview_links` and the `guest_answers` table.
- The admin's "Share preview link" box gets "Ask for an answer" and lists the answers.
- An answer costs one link query and one batch.
- Not yet: answers for plugin items through MCP (core's MCP tools do not know the installed plugins; a
  plugin uses the hook), and a notice to the owner when an answer arrives.
