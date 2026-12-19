# @pagewell/core

The domain core of Pagewell. It knows no hosting platform: it talks to the outside through
small **ports** (TypeScript types) that an adapter fills for Node or Cloudflare Workers.
This first part holds the kernel (errors, logger, hooks bus) and the port types with an
in-memory fake for each. Services, repos and the database schema follow.

```ts
import { AppError, createHooks, createLogger, toErrorResponse } from "@pagewell/core";
import { fixedClock, memoryKv, memoryLogSink } from "@pagewell/core/ports";

const log = createLogger("req-1", memoryLogSink().sink);
toErrorResponse(new AppError("not_found", "Post not found")); // { status: 404, body: { error: … } }

const clock = fixedClock();
const kv = memoryKv(clock);
await kv.put("link:1", "user-1", { expirationTtl: 600 });
clock.advance(600_000);
await kv.get("link:1"); // null: the TTL has passed
```

## Exports (`.`)

| Export                                  | What it does                                                                                         |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------- |
| `AppError`, `ERROR_STATUS`, `ErrorCode` | Errors with a stable `code`; clients switch on the code, never on the message                        |
| `toErrorResponse(err)`                  | Any thrown value to a safe HTTP error; unknown errors become a generic 500 (no SQL, no stack)        |
| `createLogger(requestId, sink?)`        | JSON log lines with the request id; secret-looking fields and tokens in text are redacted            |
| `redact`, `scrub`                       | The redaction the logger uses                                                                        |
| `createHooks(log)`, `HookEvents`        | Typed observer bus; a failing handler is logged and skipped. Events are added by declaration merging |
| `Actor`                                 | Who performs an action: a user, or an AI client acting for a user (drafts only)                      |
| `ipRateKey(ip)`                         | Rate-limit key for an IP: IPv4 as is, IPv6 by its /64 prefix                                         |

## Exports (`./ports`)

| Port          | What core uses it for                       | Fake                     |
| ------------- | ------------------------------------------- | ------------------------ |
| `Storage`     | Media files and backups                     | `memoryStorage()`        |
| `Kv`          | Short-lived keys with a TTL (codes, links)  | `memoryKv(clock?)`       |
| `PageCache`   | Rendered public pages                       | `memoryPageCache()`      |
| `Background`  | Best-effort work after the reply            | `collectingBackground()` |
| `RateLimiter` | Limits per rule (`RATE_LIMITS`) and key     | `memoryRateLimiter()`    |
| `Captcha`     | Bot check on sign-in and visitor forms      | `fakeCaptcha()`          |
| `EmailSender` | Sign-in links, resets, invites, form copies | `recordingEmail()`       |
| `Assets`      | Static files shipped with the site          | `memoryAssets(files)`    |
| `Clock`       | The current time (`systemClock`)            | `fixedClock(start?)`     |
| `Ids`         | Record ids as ULIDs (`createIds`, `ulid`)   | `seqIds(start?)`         |
| `LogSink`     | Where log lines go                          | `memoryLogSink()`        |

The `Db` port comes with the database schema. Why ports and fakes live here: ADR 0014.

## Rules

- No `node:*`, Worker types, `hono` or adapter imports (a lint rule checks this).
- Fakes are for tests; `memoryRateLimiter` also fits a single process.
