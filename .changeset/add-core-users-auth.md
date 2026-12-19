---
"@pagewell/core": minor
"@pagewell/schemas": minor
---

Add the users module and password sign-in with sessions. Every user now has a username and an optional email (`UsernameSchema`, `LoginNameSchema`); sign-in takes either. New schemas for the setup link, recovery codes and external sign-in requests, and the tables they need in the baseline migration (ADR 0018).
