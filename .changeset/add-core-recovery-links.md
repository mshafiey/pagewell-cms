---
"@pagewell/core": minor
---

Add owner setup and recovery without email: a one-time setup link that makes the first owner with 10 recovery codes, password reset by recovery code or by a 15-minute hosting reset link, email sign-in, reset and invite links, and a signed extension point that lets a plugin ask for a 10-minute sign-in link for a linked external identity. Every reset ends all sessions, is audited and shows a notice at the next sign-in (ADR 0018, ADR 0019).
