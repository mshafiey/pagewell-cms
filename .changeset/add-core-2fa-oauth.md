---
"@pagewell/core": minor
---

Add the optional second factor (TOTP with backup codes, passkeys through `@simplewebauthn/server`), a short signed ticket between the factors, "My account" overview and factor removal, and MCP OAuth: stateless client registration, consent, PKCE token exchange with rotating refresh tokens, and access-token checks that re-read the grant on every request.
