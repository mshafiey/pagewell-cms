# 0019 External one-time sign-in link for a linked identity

- Status: proposed
- Date: 2026-12-19

## Context

Some owners reach their site mostly through another service, for example a chat bot run by a
plugin's operator. They forget passwords and have no email. A plugin should be able to give
such an owner a way in without a password, but core must stay free of any one service, and
recovery codes and the hosting reset (ADR 0018) must keep working when the plugin is gone.

## Options

1. Each plugin adds its own sign-in route and session code: duplicated, easy to get wrong.
2. One core extension point: a signed request from the plugin makes a normal one-time sign-in
   link for a user's linked identity.
3. A full OAuth/OIDC client in core for outside providers: far more than the need.

## Decision

Option 2.

- A person links an identity `(provider, subject)` to their own account (`linkExternalIdentity`,
  people only, audited); one identity belongs to one user. They can unlink it.
- `issueExternalLoginLink(deps, secret, request)` checks `signature` = HMAC-SHA256 (hex) of
  `pagewell-external-login-v2\n<admin origin>\n<provider>\n<subject>\n<issuedAt>` with a secret the plugin
  and the site share (at least 32 characters; the plugin passes it from its own config).
  `signExternalLoginRequest` makes the signature for the sending side.
  The admin origin binds a request to one site, even when two sites share the secret.
- A request older than 5 minutes, or more than 5 seconds ahead, is refused (a time far ahead
  would block the identity's later requests until then). It is taken only if
  `issuedAt` is newer than the last one taken for that identity (a guarded update of
  `external_identities.last_request_at`), so a copied request cannot get a second link.
- It issues a `login_links` row with purpose `external`: single use, 10 minutes, token only as
  a hash, signed in through the same link page as email links, then the usual second factor.
  Each link is in the audit log (`auth.external_link`, with the provider); every refusal gives
  one answer and logs its cause.
- It is an extra way in. It never replaces recovery codes or the hosting reset.

## Consequences

- A plugin gets a safe sign-in path with a few lines; core knows no provider.
- Whoever holds the shared secret can sign in as any linked user of that provider: plugins keep
  it in server config only, and the operator rotates it by changing both sides.
- The plugin contract (P19) will let a plugin register its provider name and secret.
