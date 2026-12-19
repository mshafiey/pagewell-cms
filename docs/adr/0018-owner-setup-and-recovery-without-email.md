# 0018 Owner setup and account recovery without email

- Status: proposed
- Date: 2026-12-19

## Context

Most site owners have no email address of their own, or none they read. The earlier codebase
made the first owner from an email in the server config and reset passwords by email link.
A new site must start without a default password, and a lost password must not lock the owner
out when there is no email. The admin is open to the internet (ADR 0012).

## Options

1. Keep email as the only identity and recovery path: simple, but most owners cannot use it.
2. A sign-in name for everyone, email optional; recovery by one-time codes and by a link that
   only someone with hosting access can make.
3. Passkeys as the recovery path: good, but owners lose phones too, and not every device has one.

## Decision

Option 2.

- **Username.** Every user has a unique, lowercase `username` (3–32 of `a-z 0-9 . _ -`, no
  `@`). `email` is optional and unique when set. Sign-in takes either (an `@` means email).
  A password may not equal the username or the email.
- **Setup link.** While no active owner exists, the server makes a one-time setup link
  (`login_links` row with purpose `setup` and no user; only the SHA-256 of the token is
  stored; 30 minutes) and returns it; the command-line tool prints it to the operator's
  terminal, never to a log. A new link replaces the old one. Using it creates the
  owner, the password and the recovery codes in one batch guarded by "no active owner" and
  "the link still exists", so two tabs cannot make two owners. After that no link is made.
- **Recovery codes.** At setup the owner gets 10 one-time codes, shown once (16 base32
  characters, 80 bits). Only HMAC-SHA256 hashes with a server key are stored, in
  `recovery_codes`. One code sets a new password once; the answer says how many are left.
  A signed-in person makes a new set (fresh session needed); the old set stops working.
- **Hosting reset.** A command run with hosting access makes a reset link (purpose
  `host_reset`, 15 minutes, single use) for an owner. Hosting access is the proof of
  ownership, so this reset also removes the person's passkeys and authenticator app.
  A recovery code does not remove them: a stolen list of codes alone must not get past the
  second factor. The email "Forgot password?" link stays, for users who have an email.
- **Every reset** (email link, recovery code, hosting) ends all sessions, disconnects the
  person's AI apps, writes `auth.password_reset` with the method to the audit log, and the next
  sign-in answers with a one-time notice (`SecurityNotice`), read from the audit log.
- One-time links keep their token in the URL fragment, so access logs and referrers never see it.

## Consequences

- Schema: `users.username`, nullable `users.email`, nullable `login_links.user_id` (only for
  `setup`), new purposes, `recovery_codes`. Changed in the unreleased baseline migration.
- Invites without email: the inviter gets the one-time invite link to pass on.
- Adapters document how the reset command reaches the site (Node: the local database file;
  Cloudflare: a statement through the platform CLI).
- Passkey-only recovery can come later as one more method.
