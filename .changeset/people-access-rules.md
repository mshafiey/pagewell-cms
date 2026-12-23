---
"@pagewell/core": minor
"@pagewell/schemas": minor
"@pagewell/server": minor
---

Giving people access is stricter (ADR 0083). Once a person has signed in or has any way to sign in, only an owner can make a new password link for them; an older invite then stops working. Open invites also end when somebody who manages people loses that right, and when the invited person gets a higher role. An invite, a password link, a higher role, access given back and a second-factor reset need a sign-in from the last 15 minutes, and links are in the audit log. In code: `issueInviteLink` is now `issuePasswordLink`, and it, `inviteUser`, `changeUserRole`, `reactivateUser` and `resetTwoFactor` take the session after the actor.
