---
"@pagewell/cli": minor
"@pagewell/server": minor
"@pagewell/adapter-node": minor
"@pagewell/adapter-cloudflare": patch
"create-pagewell": minor
---

Add `pagewell start`: the site on a Node host, in production mode (ADR 0078). It takes its settings from the environment only, names the missing ones, applies pending migrations and checks sign-in and forms with Cloudflare Turnstile. `PAGEWELL_PROXY_HEADER` (the header with the visitor's address, or `none`) is required, and it listens on `127.0.0.1` unless `HOST` says otherwise. `doctor` lists the new settings.

`turnstileCaptcha` moves to `@pagewell/server` and refuses when Cloudflare does not answer in 5 seconds. The language cookie is `Secure` on an https site behind a proxy too. The Node adapter lets the hosts of `server.public.captchaHosts` into the admin page, and `close()` cuts off connections that are still open after 5 seconds.
