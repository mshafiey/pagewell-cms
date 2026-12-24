# 0096 Sign-in links by email, with Brevo or Resend

- Status: proposed
- Date: 2026-12-24
- Changes: [0018](0018-owner-setup-and-recovery-without-email.md) (the setup link may also go by email)

## Context

The server could already make sign-in and reset links, but no adapter had an email sender and no screen asked for a link.
Owners of the first Pagewell sign in with "Email me a sign-in link", use "Forgot password?" and get their first link by
email. All three were missing here. Many sites still have no email provider (ADR 0018).

## Options

1. Every project writes its own `EmailSender`. No work here, but then almost no site has one.
2. SMTP. Works with any provider, but Workers have no SMTP client without a new dependency.
3. The two providers of the first Pagewell, over plain HTTPS, chosen by the key that is set.

## Decision

Option 3.

- `emailSenderFrom(settings, log)` in `@pagewell/server` fills the port. Settings: `BREVO_API_KEY` or `RESEND_API_KEY`,
  `EMAIL_FROM`, and `EMAIL_PROVIDER=resend` for a site that has both keys. Both adapters' sites use it; a project may
  still pass its own sender.
- Without a key or a sender address email is `off`. The sign-in screen then offers no email link, because it would
  promise an email that never comes. Password, recovery codes and the hosting reset work as before.
- The log says that a send failed, never the address, the text or the key.
- `OWNER_EMAIL` lets `/admin/setup` email the setup link while there is no active owner. The address comes from the
  settings, never from the request; the answer is always the same; a new email waits 5 minutes, so a stranger
  cannot keep ending the owner's link. The new owner gets this address unless they type another.
- The page of a sign-in link still asks for a press on "Sign in": mail programs open links to check them.

## Consequences

- An account without an email cannot use these links; the setup form now asks for one (optional).
- A new provider is one more function in `email.ts`.
- With a provider set, invites and security notices reach people who have an email on their account.
