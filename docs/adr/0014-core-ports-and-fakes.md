# 0014 Core ports: where they live and how core stays platform-free

- Status: proposed
- Date: 2026-12-19

## Context

Core talks to the platform only through ports (ADR 0004). The first core piece adds the
port types, so we must fix where they live, how tests get stand-ins for them, and how we
stop platform types from slipping into core. The `Db` port needs the Drizzle schema, which
comes in the next piece.

## Options

1. Port types in `@pagewell/core/ports`, fakes in a separate `@pagewell/testing` package:
   one more package to version for a few small functions.
2. Port types and in-memory fakes together in `@pagewell/core/ports`: one import for
   adapters and tests; fakes are tree-shaken from production bundles.
3. Each package writes its own fakes: the same code many times, and fakes drift from the port.

## Decision

- `@pagewell/core/ports` exports every port type and one in-memory fake per port:
  `memoryStorage`, `memoryKv`, `memoryPageCache`, `collectingBackground`,
  `memoryRateLimiter`, `fakeCaptcha`, `recordingEmail`, `memoryAssets`, `fixedClock`,
  `seqIds`, `memoryLogSink`. The built-in `systemClock` and `createIds` live there too.
- Fakes behave like the real thing where it matters to callers: `memoryKv` honours TTLs on
  a clock and refuses a TTL under 60 seconds; `memoryStorage` pages its `list`;
  `memoryPageCache` stores GET only; `collectingBackground` never leaks an unhandled rejection.
- Core owns the rate-limit rule names and numbers (`RATE_LIMITS`); adapters only enforce them.
- `@pagewell/core` compiles with `lib: ["ES2023", "WebWorker"]` and `types: []`: only
  web-standard globals that exist on Node and on Workers. A Biome `noRestrictedImports`
  override forbids `node:*`, `hono`, `@hono/*`, `@cloudflare/*`, `@pagewell/server` and
  `@pagewell/adapter-*` in `i18n`, `schemas`, `render` and `core`.
- Core holds the `Captcha` and `EmailSender` ports only. Provider code (a captcha check, email
  APIs) is added where its first caller needs it, in an adapter or a small package.
- The `Db` port, its test driver (`@pagewell/core/testing`) and the `Platform` bundle come
  with the database schema; the final `Platform` shape gets its own ADR with the adapters.

## Consequences

- Adapters and tests import one subpath; a port change shows up in its fake at once.
- Production code can import a fake by mistake; names (`memory*`, `fake*`, `seq*`) and review
  catch it.
- A port method needs a real caller; fakes grow only with the port.
