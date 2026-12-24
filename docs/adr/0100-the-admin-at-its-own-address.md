# 0100 The admin at its own address

- Status: proposed
- Date: 2026-12-24

## Context

The first Pagewell had its admin at `admin.example.com`, with the API and MCP beside it. The new core has one address for
everything: `example.com/admin` and `example.com/mcp`. The owner wants the addresses of the first Pagewell back.

## Options

1. Two Workers, as in the first Pagewell. Two deploys, two sets of bindings, and versions that can differ.
2. One Worker (or Node process) that answers on two addresses and looks at the host.

## Decision

Option 2. `CoreConfig.siteOrigin` names the website when `adminOrigin` is another address. Without it nothing changes.

- **Cloudflare:** a site with its own domain gets `admin.<domain>` too (without a `www.`). `cloudflare-setup` checks that
  both names are free, connects them, adds them to the bot check and sets `ADMIN_URL`. A `workers.dev` site keeps `/admin`.
- **Node:** the optional setting `ADMIN_URL`. The reverse proxy must pass the `Host` header on.
- **The admin's address** has the admin at `/`, its API, `/mcp`, OAuth, upload and preview links, and photos. Never the website.
- **The website's address** sends `/admin`, `/mcp`, OAuth, upload and preview addresses on to the admin's address (308). It
  does not answer the admin API.
- Targets of a redirect, links and origin checks use the settings, never the `Host` header.

## Consequences

- The session cookie belongs to the admin's address only, so a script on the website cannot use it.
- On a site that gets the new address, people sign in again, passkeys must be added again (they belong to a host), and AI
  apps must be connected again.
