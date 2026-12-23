---
"@pagewell/adapter-cloudflare": patch
"create-pagewell": patch
---

A deployed Worker whose `PUBLIC_URL` was left on localhost answers "not set up yet". Before, it ran as a local site, with no bot check on sign-in and forms. A local site now answers on this computer only, not on its address in the home network.

`npm run dev` of a new Cloudflare project runs `wrangler dev --host localhost:8787`. Add `--host localhost:8787` to the `dev` script of an older project before you set `routes`: without it, Wrangler passes on the live host name.
