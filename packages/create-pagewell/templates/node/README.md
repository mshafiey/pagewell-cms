# {{name}}

A website made with [Pagewell](https://github.com/mshafiey/pagewell-cms): an MCP-first CMS.

## Run it on this computer

```sh
npm run dev
```

It prints the site's address and, the first time, a one-time link to make the owner account.
Open the admin at `/admin`. Connect your AI assistant to `/mcp`: it can write drafts, and you
publish them in the admin.

## Deploy

`pagewell.config.ts` says where the site runs: `platform: "node"` (any host with Node 22.18+).
Set these environment variables on the host (never commit them):

| Name                    | Required | What it is                                                                                                                    |
| ----------------------- | -------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `NODE_ENV`              | yes      | `production`, so that the other commands use these settings too                                                               |
| `PAGEWELL_SECRET`       | yes      | 32+ random bytes, e.g. `openssl rand -base64 32`; keep it the same                                                            |
| `PUBLIC_URL`            | yes      | The site's https address, e.g. `https://example.com`                                                                          |
| `TURNSTILE_SITE_KEY`    | yes      | The bot check on sign-in and forms: a free Cloudflare Turnstile widget for your host name                                     |
| `TURNSTILE_SECRET_KEY`  | yes      | The secret key of the same widget                                                                                             |
| `PAGEWELL_PROXY_HEADER` | yes      | The header your reverse proxy sets to the visitor's address, e.g. `x-forwarded-for`, or `none` when visitors connect directly |
| `HOST`                  | no       | The address it listens on. Default `127.0.0.1`: only this machine                                                             |
| `PORT`                  | no       | Default `3000`                                                                                                                |
| `PAGEWELL_DATA_DIR`     | no       | Database, media and backups. Default `./data`; back it up                                                                     |
| `BREVO_API_KEY`         | no       | Sends sign-in and reset links with [Brevo](https://www.brevo.com)                                                             |
| `RESEND_API_KEY`        | no       | Sends them with [Resend](https://resend.com) instead                                                                          |
| `EMAIL_FROM`            | no       | The sender, e.g. `My site <no-reply@example.com>`; your provider must know this address or its domain                         |
| `EMAIL_PROVIDER`        | no       | `resend`: use Resend although a Brevo key is there                                                                            |
| `OWNER_EMAIL`           | no       | The first owner's address: `/admin/setup` can then email the setup link                                                       |
| `SHARED_EMAIL`          | no       | `1`: the sender is shared between sites, so the owner sees a reminder to get an own one                                       |

`npx pagewell doctor` checks them: it prints only `set` or `missing`, never a value. Without an email key and `EMAIL_FROM`, the
sign-in screen offers no email links; passwords, recovery codes and `reset-owner` work the same.

Then run `npm start` (`pagewell start`). It applies pending database migrations and serves plain http on
`PORT`, so put a reverse proxy with https in front. It takes its settings from the environment only: your
local `.env` is not read. The first time, run `npx pagewell setup-link` in a terminal of the host for the
one-time link to make the owner account. Give it the same settings as `npm start`: with another data
folder it makes a second, empty database.

### The reverse proxy

- Use one proxy only. `PAGEWELL_PROXY_HEADER` must hold a bare IP address, without a port; when it holds a
  list, the last entry counts. Sign-in is refused while the header is missing or holds something else.
- The proxy must set the header itself, or add to it: a visitor can send one too.
- With the proxy on the same machine, keep `HOST` as it is. Set `HOST=0.0.0.0` when the proxy is on another
  machine or the site runs in a container. Then only the proxy may reach the port (a firewall or a private
  network): whoever reaches it directly can invent an address for each request and pass the limits.

## Commands

| Command                                              | What it does                                                                                                                             |
| ---------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| `npx pagewell migrate`                               | Applies pending database migrations                                                                                                      |
| `npx pagewell jobs run`                              | Runs the background jobs once (when your host schedules them)                                                                            |
| `npx pagewell import <export.json> --media <folder>` | Fills a new, empty site from the export file of another one, with its photos. Make the owner account first                               |
| `npx pagewell setup-link`                            | A new one-time link to make the owner account, while none exists                                                                         |
| `npx pagewell reset-owner`                           | Lost the owner password and recovery codes: a one-time link (15 minutes) to set a new one. Run it where the site's data and settings are |

Rules for AI agents working in this folder: [AGENTS.md](AGENTS.md).
