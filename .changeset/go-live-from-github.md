---
"@pagewell/cli": minor
"create-pagewell": minor
---

A new Cloudflare project has the GitHub workflow "go live": the owner puts the site online and gets the first login link from a phone, with one Cloudflare token as the only secret. Its step `pagewell cloudflare-setup` finds or makes the database, the bucket, the KV namespace and the bot check. A site that takes Pagewell from git calls the same workflow, pinned to a commit (ADR 0084).
