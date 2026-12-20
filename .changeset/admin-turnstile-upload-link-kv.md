---
"@pagewell/admin": minor
"@pagewell/server": minor
"@pagewell/adapter-cloudflare": patch
"@pagewell/core": patch
---

The admin sign-in and recovery screens show the Turnstile widget when the site has a captcha site key and send its token; `serveStatic` takes `captchaHosts` for the admin page CSP (the Cloudflare Worker passes Turnstile's origin). The upload link keeps its in-progress mark under its own key, so no key is written twice within a second (Workers KV's limit).
