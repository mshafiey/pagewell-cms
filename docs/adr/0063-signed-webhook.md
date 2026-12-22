# 0063 Signed webhook for live changes

- Status: accepted
- Date: 2026-12-21

## Context

The published-items feed (ADR 0062) lets another system read what a site has published, but it
learns of a change only when it reads again, and of a removal only by reading everything. The owner
wants one other system (for example a directory site) told at once when something goes live,
changes while live or leaves the live site. Calling another server from the site is a risk of its
own: the address can point inside a network (SSRF), the signing secret can leak, and a slow or
broken receiver must never slow down publishing.

## Options

1. Send the request inside the publish request. Simple, but publishing waits for the receiver.
2. Send it after the reply (`Background`). Publishing does not wait, but a failed send is lost.
3. An outbox table that a live change adds a row to, sent by the jobs runner, with a few retries.

## Decision

Option 3.

- **One webhook per site**, in its own one-row table. Only a person with `settings:manage` sets,
  rotates or removes it (`/api/admin/webhook`); AI clients are refused in the service. Each change is
  audited with the host only.
- **Address:** https, a named host on the default port, no user name; no IP number in any form and
  no local name (`safePublicUrl`, shared with the photo fetch). The adapter's outgoing fetch checks
  again after the name is resolved (ADR 0027). Redirects are never followed: a 3xx is a failure.
- **Secret:** 32 random bytes made by the server, base64url. It is in the answer of a set or a
  rotation only, stored encrypted (AES-GCM, a key derived from the server secret for this purpose),
  and never in another answer, a log line, an audit row or an MCP answer. Setting a new address
  makes a new secret.
- **Events:** core emits `content:live` (`published`, `updated`, `unpublished`) for posts, pages and
  plugin items, also for a scheduled publish (one event for all items a run makes live). The
  listener adds one outbox row per item in ONE insert that also checks a webhook is set, so a
  change costs one query and publishing never waits for a send.
- **Sending:** every jobs run (every 5 minutes) sends up to 5 due rows, oldest first, as
  `POST` with `content-type: application/json` and a 5 second timeout. Body:
  `{ "event", "type", "id", "at", "links": [{ "locale", "url" }] }`: one message per change.
  `links` holds the item's public address in each language only while it is live when sent: none
  for `unpublished`, none once it left the live site, so a draft's address never leaves the site.
  Addresses use the public site's origin; when the server does not know it, `links` is empty and
  the run logs a warning (an address on the admin host would be wrong).
- **Signature:** `Pagewell-Signature: t=<unix seconds>,v1=<hex HMAC-SHA256 of "<t>.<body>">`, the
  secret's text as the key. The receiver refuses a `t` more than 5 minutes away and compares in
  constant time (example below).
- **Bounds:** 5 tries per change (waits of 1, 5, 30 and 120 minutes), then it is dropped and
  logged without the secret. Each send run first trims the outbox to the newest 200 rows.
- **At least once:** a message can arrive twice (two runs that overlap, or an answer lost after
  the receiver took it). The receiver treats `id` + `at` as the message's key and ignores a repeat.
- **AI:** `get_site_info` part `summary` shows `webhook: { set, host }`; the AI cannot change it.

| Threat                                 | Answer                                                                                   |
| -------------------------------------- | ---------------------------------------------------------------------------------------- |
| SSRF to the host's network or metadata | https on the default port only; no IP literal or local name; DNS checked again on Node   |
| SSRF through a redirect                | Redirects are never followed; the address is checked again before each send              |
| Secret leak                            | Shown once, stored encrypted, kept out of answers, logs, audit rows, errors and MCP      |
| A forged message                       | HMAC-SHA256 with a secret only the site and the receiver know; rotation ends the old one |
| A replayed message                     | The signed time `t`; the receiver refuses one older than 5 minutes                       |
| A slow or dead receiver                | Publishing only adds a row; 5 second timeout, 5 sends per run, 5 tries per change        |
| Flooding the outbox                    | Trimmed to 200 waiting changes at each run; the oldest go first                          |
| A draft's address leaks                | `links` only for items live when sent; none for `unpublished`                            |
| The AI points the webhook elsewhere    | People only, checked in the service; the AI sees `set` and the host                      |

### Checking a message (receiver side)

Any runtime with Web Crypto (Node 20+, Workers, Deno, browsers):

```js
async function isFromPagewell(secret, header, rawBody, nowSeconds = Math.floor(Date.now() / 1000)) {
  const parts = Object.fromEntries(header.split(",").map((p) => p.split("=")));
  const t = Number(parts.t);
  if (!Number.isInteger(t) || Math.abs(nowSeconds - t) > 300) return false; // replay window
  const enc = new TextEncoder();
  const key = await crypto.subtle.importKey(
    "raw",
    enc.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["verify"],
  );
  const mac = Uint8Array.from((parts.v1 ?? "").match(/../g) ?? [], (h) => parseInt(h, 16));
  // `verify` compares in constant time.
  return crypto.subtle.verify("HMAC", key, mac, enc.encode(`${t}.${rawBody}`));
}
```

Use the raw body as received, before any JSON parsing. Store each message's `id` and `at` and
ignore a repeat: delivery is at least once, and this also stops a replay inside the window.

## Consequences

- A change reaches the receiver within about 5 minutes (one jobs run), or later when it fails.
- The weekly backup leaves out the webhook and its outbox (a secret, and work in flight): after a
  restore the owner sets the webhook again and gives the receiver the new secret.
- The admin panel has a Webhook screen for owners and admins (`/admin/webhook`): set or change the
  address, copy the secret once, make a new secret, remove. Each step that ends the current secret
  asks for a confirmation. `get_site_info` gives the AI the screen's address (`ownerSetsItAt`) for the owner.
- A second webhook, per-event filters or a delivery log are not part of this; each needs its own ADR.
