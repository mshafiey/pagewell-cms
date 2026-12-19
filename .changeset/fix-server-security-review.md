---
"@pagewell/server": patch
"@pagewell/core": patch
---

Fix findings of a security review of the HTTP layer: upload and preview link keys are never logged; an old upload link is refused before its body is read and counts on the `open` limit; link errors get the API headers; HSTS drops `includeSubDomains`; sign-in refuses a request without the caller's address; the 404 path counts the public limit before the redirect lookup; the public site takes its origin from config (`PublicOptions.siteOrigin`), never the `Host` header; OAuth token and register refuse a foreign `Origin`; `assertCoreConfig` refuses a plain-http admin origin outside localhost (ADR 0026).
