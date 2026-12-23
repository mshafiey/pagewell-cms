# 0083 Giving other people access: password links and a recent sign-in

- Status: accepted
- Date: 2026-12-22

## Context

An owner or admin invites a person with a link that sets their first password (ADR 0018). The link worked for every
account without a password. But a person can sign in without one: with an email link, or with a linked account
(ADR 0019). An admin could make a new invite for such a person, use it themself and be that person.

Adding a sign-in method to one's own account needs a sign-in from the last 15 minutes. Inviting a person or giving a
higher role did not, although it gives a stolen session the same thing: a way back in.

Also, a person without email who lost their password and their recovery codes had no way back.

## Options

1. No new link after the first sign-in, for anybody. Safe, but the person without email stays locked out.
2. A new link for everybody who manages people. An admin can then take over any account below them.
3. A new link after the first sign-in, from an owner only.

## Decision

Option 3, and a recent sign-in for whoever gives access.

- **An account is somebody's** once they signed in, or have a password, a passkey, an authenticator app or a linked
  account. Before that, whoever manages people makes an invite link (72 hours).
- **After that only an owner** makes a link for a new password (purpose `owner_reset`, 24 hours: it is passed on by
  hand). It is a reset like the others: all sessions end, the AI apps are disconnected, and the answer of the next
  sign-in names the reset (`owner_link`). The second factor stays; removing it is a step of its own.
- **An invite made earlier stops working** when the account becomes somebody's, not only when it has a password. Its
  maker may still have it.
- **Open invites end** when somebody who manages people loses that right: they may still have a link they made. No row
  says who made one, so all open invites end, and the others make new ones. An invite also ends when its person gets a
  higher role.
- Both links are in the audit log with the person who made them (`user.invite_link`, `user.password_link`), never the
  link itself.
- **A recent sign-in** (15 minutes, the person's own session) is needed to invite, to make a link, to give a higher role,
  to give access back and to reset a second factor. Lowering a role and removing access do not need it: they only take
  power away, and must work at once.

## Consequences

- An owner can still get into any account below them: with a link and a reset of the second factor. Both are audited, and
  the person's old password stops working. An owner has all rights on the site anyway.
- A person who first signs in with an email link cannot use their invite after that; they ask for a reset by email, or
  an owner for a link.
- Whoever invites a person types their email address. An admin who types their own can ask for a reset by email later.
  The reset is audited and named at the person's next sign-in, so check the address of a new person.
- New and repeated invites share one limit per person who invites.
- `issueInviteLink` is now `issuePasswordLink`, and the services that give access take the session.
