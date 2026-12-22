---
"@pagewell/admin": minor
"@pagewell/mcp": minor
"@pagewell/knowledge": patch
---

The owner can change Business and voice by hand: the draft of the AI while one waits, else the live profile. When the profile changed meanwhile nothing is saved: the form shows the newer words with the person's own on top. `save_business_draft` takes `draftUpdatedAt` and, while a draft waits, refuses a change by an AI that has not read that draft as it is now, so words the owner wrote into it are never replaced unseen.
