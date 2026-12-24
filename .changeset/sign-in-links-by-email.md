---
"@pagewell/schemas": minor
"@pagewell/core": minor
"@pagewell/server": minor
"@pagewell/adapter-cloudflare": minor
"@pagewell/adapter-node": minor
"@pagewell/cli": minor
"@pagewell/admin": minor
"@pagewell/knowledge": patch
"create-pagewell": minor
---

Sign in by email, as in the first Pagewell: "Email me a sign-in link", "Forgot password?" and "Send me the setup link", on sign-in screens with its design. Set `BREVO_API_KEY` or `RESEND_API_KEY`, and `EMAIL_FROM`; `OWNER_EMAIL` allows the setup link by email. Without them nothing changes, and the sign-in screen offers no email links. `emailSenderFrom` in `@pagewell/server` is the sender for a custom server. The first owner can now add an email address in the setup.
