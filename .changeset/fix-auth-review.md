---
"@pagewell/core": minor
---

Harden sign-in after a security review. Password and TOTP tries are counted before the check (no parallel guesses), a hard password lock is replaced by a short growing wait per account plus a limit per network (new `login_failures` table), and the password hash cost rises to 30,000 iterations with an upgrade at the next sign-in. Adding a second factor, approving an AI app and changing the password need the person themself in a recent sign-in. Invite links work only for a user without a password and need a manager of higher rank; a reset or password change ends the person's other one-time links. External sign-in requests are bound to the admin origin and may be at most 5 seconds ahead. `createDeps` refuses a weak `authSecret` (`assertCoreConfig`), TOTP codes compare in constant time, and a single sign-out is audited.
