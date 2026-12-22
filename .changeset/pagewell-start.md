---
"@pagewell/cli": minor
"@pagewell/server": minor
"@pagewell/adapter-node": minor
"@pagewell/adapter-cloudflare": patch
"create-pagewell": minor
---

Add `pagewell start`: the site on a Node host, in production mode (ADR 0078). It takes its settings from the environment only, names the missing ones, applies pending migrations and checks sign-in and forms with Cloudflare Turnstile. `doctor` lists the new settings. `turnstileCaptcha` moves to `@pagewell/server`, and the Node adapter lets the hosts of `server.public.captchaHosts` into the admin page.
