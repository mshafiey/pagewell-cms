# 0012 Security baseline

- Status: proposed
- Date: 2026-12-19

## Context

Sites belong to small businesses; the admin is open to the internet; an AI connects over
MCP. The earlier codebase aimed at OWASP ASVS level 2. Core must keep that bar on every platform.

## Decision

- Target: OWASP ASVS level 2 for core, server and admin.
- Admin login: email + password (slow, peppered hash), lockout, captcha; or a one-time email
  link; passkey or TOTP as optional second factor. Sessions: random token, only its hash
  stored, cookie `HttpOnly; Secure; SameSite=Strict`, idle and max age, rotate on login.
- Every state-changing admin request: role check in the service + CSRF `Origin` check.
- MCP: OAuth 2.1 authorization code with PKCE `S256`; short access tokens, rotating refresh
  tokens (reuse revokes the grant); codes and tokens stored as hashes only; exact redirect
  URIs. Open machine endpoints touch no storage before a valid code or token.
- Rate limits and captcha through ports on login, links, MCP, public forms and search.
- Headers: strict CSP per response type, no inline handlers, HSTS, `frame-ancestors 'none'`
  for admin. Third-party scripts only on public pages, only from enabled plugins.
- Uploads: size limits, magic-byte check, no SVG in v1, generated storage keys.
- Audit log for every write (actor, action, target, time, `via_ai`, keyed IP hash);
  append-only.
- Secrets only in environment variables; never in code, database, logs or client bundles.
- Supply chain: pinned dependencies and Actions, lockfile, audit, CodeQL, secret scanning
  with push protection, dependency review, Dependabot, npm provenance. Reports go through
  GitHub private vulnerability reporting (`SECURITY.md`).

## Consequences

- Adapters must provide working `RateLimiter` and `Captcha` ports (or a documented "off"
  mode for local development only).
- A security checklist with evidence per ASVS item is kept in `docs/security.md`.
