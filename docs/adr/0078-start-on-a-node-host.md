# 0078 Run a site on a Node host with `pagewell start`

- Status: accepted
- Date: 2026-12-22

## Context

`pagewell dev` is always local, so a project on Node had no command for a real host. ADR 0034 left it out
until sign-in had a real bot check, because the Node adapter refuses production without one (ADR 0027).
The admin and the visitor forms now have the Cloudflare Turnstile widget, but only the Cloudflare adapter
could check its answer.

## Options

For the bot check on Node:

1. Start without one: password guessing and form spam then meet only the rate limits, against ADR 0027.
2. Let the project config bring its own: the admin's widget knows only Turnstile, so nothing else works.
3. Turnstile here too: it works on any host, and the code exists. The host needs a free Cloudflare
   widget, and Cloudflare sees the visitors who sign in or send a form.

For the settings: read `.env` like the other commands, or only the environment of the process.

For the visitor's address: a default with a warning, or a required answer. The sign-in limits count per
address (ADR 0020). Behind a proxy whose header is not named, all visitors have the proxy's address, and 30
wrong sign-ins of a stranger in an hour lock the owner out.

## Decision

- Option 3. `turnstileCaptcha` moves to `@pagewell/server`, as `serveStatic` did (ADR 0035), and both
  adapters' sites use it. `@pagewell/adapter-cloudflare` still exports it.
- `pagewell start` always runs in production mode, whatever `NODE_ENV` says, and only for platform `node`.
- Turnstile is required: no other bot check works with the admin today. No answer in 5 seconds is a refusal.
- It needs `PAGEWELL_SECRET`, `PUBLIC_URL`, `TURNSTILE_SITE_KEY`, `TURNSTILE_SECRET_KEY` and
  `PAGEWELL_PROXY_HEADER`. It reads them from the environment only: a project's `.env` holds the secret of a
  developer's computer. When some are missing it names all of them, never a value, and stops.
- The adapter applies pending core and plugin migrations before it listens, as in `dev`.
- It makes no account and prints no setup link, because a host keeps its output as a log (ADR 0018). While
  there is no owner it names the command to run: `pagewell setup-link`.
- `PAGEWELL_PROXY_HEADER` is the header with the visitor's address, or `none` when visitors connect
  directly. The operator must say which; there is no default.
- It serves plain http; https is the work of a reverse proxy. It listens on `127.0.0.1` unless `HOST` names
  another address, because a caller who reaches the port directly can write the proxy's header.
- On a stop signal open requests get 5 seconds, then the connections are cut and the database is closed.
  A failed close exits 1.

## Consequences

- A business repo can run its site on any host with Node.
- `doctor` lists the new settings, so a project that was "Ready" now misses the Turnstile keys
  and the proxy header. Commands that only open the database do not ask for them.
- `doctor` still reads `.env` and can say `set` for a setting that `start` does not get.
- One process per data folder: the rate limits and the page cache are in its memory.
- A container needs `HOST=0.0.0.0`, and a network where only the proxy reaches the port.
- One proxy only: the last entry of the header counts. With a second proxy in front, that entry is the
  address of the first proxy.
- Another bot check needs a second widget in the admin and in the forms first.
