# @pagewell/core

The domain core of Pagewell. It knows no hosting platform: it talks to the outside through
small **ports** (TypeScript types) that an adapter fills for Node or Cloudflare Workers.
It holds the kernel (errors, logger, hooks bus, roles and permissions), the port types
with an in-memory fake for each, and the database (Drizzle schema, migrations, batch
helpers), and the modules: services and repos that take `Deps` (ADR 0017).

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
| `can`, `requirePermission(actor, p)`    | Permission checks for services; an AI actor gets only what its user's role and `ai_assistant` allow  |
| `requireLiveRight(actor, p, item)`      | Changing a live post or page: always refused for the AI, with a "drafts only" message                |
| `BUILTIN_ROLES`, `CORE_PERMISSIONS`     | The built-in roles with their rank and permissions (ADR 0016)                                        |
| `registerPermissions(defs)`, `isAiSafe` | Plugin permissions, registered once at startup; only AI-safe ones may go to `ai_assistant`           |
| `ipRateKey(ip)`                         | Rate-limit key for an IP: IPv4 as is, IPv6 by its /64 prefix                                         |
| `Deps`, `createDeps(platform, id)`      | What a service needs for one request, built from the `Platform` (ADR 0017)                           |

## Modules (`.`)

```ts
import { createDeps, getSettings, updateSettings } from "@pagewell/core";

const deps = createDeps(platform, requestId);
await getSettings(deps); // the cache first, the database on a miss
await updateSettings(deps, actor, { featureFlags: { comments: true } }); // people only, audited
```

| Module        | Exports                                                                                                                                                                                                                                             | Rules                                                                                                                                                                                                                                                                                                                                        |
| ------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| settings      | `getSettings`, `updateSettings`, `loadStoredSettings`, `DEFAULT_SETTINGS`                                                                                                                                                                           | Only changed keys are saved, with the audit row in one batch; the AI is always refused                                                                                                                                                                                                                                                       |
| plugins       | `isPluginOn`, `mayHavePlugin`, `onlyAllowedPlugins`                                                                                                                                                                                                 | `CoreConfig.allowedPlugins` wins over stored states; a plugin not on the list is off                                                                                                                                                                                                                                                         |
| audit         | `recordAudit`, `listAudit`, `purgeOldAudit`                                                                                                                                                                                                         | Append-only; IP hashes are never listed; entries are kept at least one year                                                                                                                                                                                                                                                                  |
| slugs         | `assertSlugsFree`                                                                                                                                                                                                                                   | Pages and posts share `/{locale}/{slug}`; trashed items keep their slugs                                                                                                                                                                                                                                                                     |
| trash         | `deleteForever`, `emptyTrash`, `purgeOldTrash`                                                                                                                                                                                                      | Only trashed rows go, with their revisions; people only; the job purges after 30 days                                                                                                                                                                                                                                                        |
| site-changed  | `emitSiteChanged`, `requireHumanPermission`                                                                                                                                                                                                         | `site:changed` tells caches the live site changed; human-only checks refuse the AI                                                                                                                                                                                                                                                           |
| users         | `inviteUser`, `listUsers`, `changeUserRole`, `deactivateUser`, `reactivateUser`, `changeDisplayName`, `resetTwoFactor`                                                                                                                              | Every user has a username; email is optional. Nobody grants a role at or above their own; users are disabled, never deleted                                                                                                                                                                                                                  |
| auth          | `loginWithPassword`, `setPassword`, `changePassword`, `createSession`, `getSession`, `revokeAllSessions`, `requireHuman`                                                                                                                            | Peppered PBKDF2, one hash per try, a short growing wait per account and a limit per network (ADR 0020); sessions store only a token hash and rotate on sign-in (ADR 0018)                                                                                                                                                                    |
| media         | `uploadMedia`, `uploadMediaOnce`, `uploadMediaFromUrl`, `addMediaVariant`, `listMedia`, `listMediaWithOrigin`, `getMedia`, `updateMedia`, `fixOwnMediaAlt`, `replaceMediaFile`, `deleteMedia`, `purgeDeletedMedia`, `getMediaUsage`, `getMediaUses` | Files only through the `Storage` port, under server-made keys; bytes must match the type and fit the quota; the AI fixes alt text only on its own unpublished upload; replace and delete are people only                                                                                                                                     |
| taxonomy      | `listCategoryTree`, `createCategory`, `updateCategory`, `removeCategory`, `listTagList`, `createTag`, `updateTag`, `removeTag`                                                                                                                      | Categories nest at most 3 levels with no cycle; slugs are unique per language; people only, the change and its audit row in one batch                                                                                                                                                                                                        |
| menus         | `listMenus`, `createMenu`, `updateMenu`                                                                                                                                                                                                             | One menu per place and language; every link must point at content that exists and is not trashed; people only                                                                                                                                                                                                                                |
| redirects     | `listRedirects`, `createRedirect`, `updateRedirect`, `deleteRedirect`                                                                                                                                                                               | One redirect per path, no loops, at most 2000; people only                                                                                                                                                                                                                                                                                   |
| setup         | `createSetupLink`, `completeSetup`, `hasActiveOwner`                                                                                                                                                                                                | One-time setup link (30 min) while no owner exists; makes the owner and 10 recovery codes in one guarded batch (ADR 0018)                                                                                                                                                                                                                    |
| recovery      | `resetWithRecoveryCode`, `regenerateRecoveryCodes`, `createHostResetLink`, `setPasswordWithLink`                                                                                                                                                    | No email needed: a recovery code or a 15-minute hosting reset link. Every reset ends all sessions, is audited and shows a notice at the next sign-in                                                                                                                                                                                         |
| links         | `requestLoginLink`, `issueInviteLink`, `signInWithLink`, `issueExternalLoginLink`, `linkExternalIdentity`                                                                                                                                           | Single-use links, token in the URL fragment, only its hash stored. A plugin may ask for a 10-minute sign-in link for a linked identity with a signed request (ADR 0019)                                                                                                                                                                      |
| second factor | `afterFirstFactor`, `userFromTicket`, `enrollTotp`, `confirmTotp`, `verifyTotpLogin`, `passkeyRegisterOptions`, `passkeyLoginVerify`, `removeOwnPasskey`, `disableOwnTotp`, `accountOverview`                                                       | Optional TOTP (secret encrypted at rest, no replay, lockout) or passkey; between factors only a short signed ticket. Adding or removing a factor needs a fresh sign-in                                                                                                                                                                       |
| oauth         | `registerClient`, `previewConsent`, `decideConsent`, `exchangeToken`, `verifyAccessToken`, `revokeGrant`, `revokeAllGrants`                                                                                                                         | MCP OAuth with PKCE `S256`; client registration touches no storage; the refresh token rotates and a reuse revokes the grant; every token re-reads its grant                                                                                                                                                                                  |
| posts         | `listPosts`, `countPosts`, `getPost`, `createPost`, `updatePost`, `transitionPost`, `trashPost`, `restorePost`, `listPostRevisions`, `restorePostRevision`, `canEditPost`                                                                           | Draft → review → scheduled → published; going or leaving live needs publish rights; the AI edits drafts only and keeps the languages it did not send; each save keeps the last 20 versions in one guarded batch                                                                                                                              |
| pages         | `listPages`, `countPages`, `getPage`, `createPage`, `updatePage`, `changePageBlocks`, `transitionPage`, `setHomePage`, `trashPage`, `restorePage`, `listPageRevisions`, `restorePageRevision`, `parseBlocks`                                        | Every block is checked against the core block list (strict for the AI); one home page, always published; same workflow and versions as posts                                                                                                                                                                                                 |
| search        | `searchContent`, `registerSearchIndex`, `indexEntity`, `rebuildSearchIndex`, `INDEX_VERSION`                                                                                                                                                        | FTS5 over published, untrashed posts and pages only, even when the index is stale; user words are quoted (no operators); hits are HTML-escaped with `<mark>` only; a ZWNJ word is found with or without its ZWNJ                                                                                                                             |
| jobs          | `publishDueContent`, `rebuildSearchIndex`                                                                                                                                                                                                           | Idempotent and safe to overlap: due posts and pages go live by the system in one batch (status, audit, search rows, one version bump), at most 20 each per run                                                                                                                                                                               |
| site version  | `readSiteVersion`, `registerSiteVersion`                                                                                                                                                                                                            | Public cache keys carry the version; every publish or live change bumps it, so old cached pages are never read again                                                                                                                                                                                                                         |
| forms         | `submitContact`, `submitNewsletter`, `listMessages`, `updateMessageStatus`, `deleteMessage`                                                                                                                                                         | The only public writes; the caller checks the captcha first. At most 5 messages per sender and hour, counted by a keyed day hash of the IP (never stored raw); a filled trap field stores nothing. People with `messages:manage` only, never the AI; audit rows keep no visitor words                                                        |
| seo           | `getSeoHealth`, `seoScore`, `seoLevel`                                                                                                                                                                                                              | A plain score from published content, photo alt texts, summaries and two settings; read only                                                                                                                                                                                                                                                 |
| business      | `getBusinessProfile`, `saveBusinessDraft`, `editBusinessDraft`, `approveBusinessDraft`, `discardBusinessDraft`, `sendBackBusinessDraft`, `updateBusinessProfile`                                                                                    | Business and voice: one live profile and one draft; the AI only lays parts over the draft, people approve, edit, discard or send it back                                                                                                                                                                                                     |
| ai notes      | `listAiNotes`, `addAiNote`, `finishAiNote`, `removeAiNote`, `loadAiFacts`                                                                                                                                                                           | Notes from people to their AI; a send-back reason becomes an open note and closes when the item is sent again                                                                                                                                                                                                                                |
| review        | `submitForReview`, `withdrawSubmission`, `submitManyForReview`                                                                                                                                                                                      | The AI asks a person to look at drafts (one or many with one note) and can take back only what it sent                                                                                                                                                                                                                                       |
| site preview  | `getSiteDraft`, `getSitePart`, `changeSite`, `undoSiteChange`, `redoSiteChange`, `undoOwnAiStep`, `throwAwaySiteChanges`, `keepMySiteChange`, `applySiteDraft`, `goBackToBefore`, `getSitePreview`, `getSiteLists`                                  | One preview of the whole site (look, texts, theme, menus, pages, lists) with undo; people apply it in one batch, never the AI (ADR 0021)                                                                                                                                                                                                     |
| website (AI)  | `getWebsiteMap`, `changeWebsite`, `checkWebsite`, `siteChecks`, `getTheme`, `themePreviewToken`                                                                                                                                                     | A short map of the website and changes to the preview for the AI; the same Check as the editor; the theme and its issues                                                                                                                                                                                                                     |
| content guard | `registerContentGuard`, `assertMayAddContent`                                                                                                                                                                                                       | One guard, registered at startup, that can refuse new content for a while (ADR 0021)                                                                                                                                                                                                                                                         |
| proposals     | `propose`, `proposePostChange`, `approveProposal`, `sendBackProposal`, `listWaitingProposals`, `listOpenProposals`, `getProposalChanges`, `menuLinkWarnings`                                                                                        | The AI suggests a category, a tag or a change to a live post; a person with the right approves (run with their rights) or sends it back with a note                                                                                                                                                                                          |
| approvals     | `listApprovals`, `getReviewChanges`, `listPendingReviews`                                                                                                                                                                                           | What waits for a person in one list, what a waiting item changes, and what waits or came back for the AI                                                                                                                                                                                                                                     |
| site setup    | `setupSite`                                                                                                                                                                                                                                         | First-time setup by the owner on an empty site: name and languages, then starting pages and menus, or sample content from a given starter                                                                                                                                                                                                    |
| backup        | `exportSitePart`, `runWeeklyBackup`, `backupKey`                                                                                                                                                                                                    | Export by part (people with settings rights) and a weekly backup to storage; secrets and sign-in state never leave the database                                                                                                                                                                                                              |
| sandbox       | `getSandbox`, `startSandbox`, `switchSandbox`, `stopSandbox`, `sampleStarter`, `assertNoSandbox`                                                                                                                                                    | Owner only, never the AI, on a site with no content: loads the personal or company sample (photos through `Assets`) in one guarded batch; register `assertNoSandbox` as the content guard so every content create is refused while it is on; `sampleStarter(files)` goes to `setupSite`; stop deletes only sample rows and photos (ADR 0022) |
| page guide    | `PAGES_GUIDE`, `pageOutline`                                                                                                                                                                                                                        | The AI's "pages" guide, built from the block list with one example per block and saved as `pages-guide.gen.ts` (update: `pnpm vitest run guide -u`); a page in short, one line per block                                                                                                                                                     |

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

`Platform` bundles every port with the `CoreConfig`; the adapter builds it. Why ports and
fakes live here: ADR 0014.

## Exports (`./public`)

Everything the public site may use (ADR 0008). Reads return published, untrashed rows only;
the only writes are the contact and newsletter forms. No sessions, drafts or admin services:
a test fails when a write is added to this entry.

```ts
import { createPublicDeps, findLivePost, readSiteVersion } from "@pagewell/core/public";

const deps = createPublicDeps(platform, requestId);
const version = await readSiteVersion(deps); // part of the page cache key
const post = await findLivePost(deps, "en", "hello"); // undefined for a draft
```

| Export                                                                                                                                                       | What it does                                                                                                                          |
| ------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------- |
| `createPublicDeps`, `PublicDeps`                                                                                                                             | The database, clock, ids, config and a logger for one request; no hooks                                                               |
| `listLiveCards`, `countLiveCards`, `listLiveCardsPerCategory`, `listCategoryTags`, `listLiveNeighbours`                                                      | Live post lists: by category or tag, paged, newest per category, previous and next                                                    |
| `findLivePost`, `findLivePage`, `findLiveHomePage`, `findCategory`, `listLiveTags`, `listLiveSlugs`, `listCategoryNames`                                     | One live item, its tags and its slug in every language                                                                                |
| `listLiveMedia`, `findSiteMenus`, `listContentSlugs`, `listLiveAddresses`, `listLivePages`, `listTagNames`, `findLiveTheme`, `findLiveLists`, `allLiveLists` | Photos with alt text (another language's as fallback), menus, menu links to live content, sitemap addresses, the live theme and lists |
| `pageBlocks`, `bodyMediaIds`                                                                                                                                 | The blocks a visitor sees (valid and not hidden) and every photo they show, for one media query                                       |
| `listPublicPosts`, `lookupRedirect`, `searchContent`, `readSiteVersion`, `loadStoredSettings`                                                                | The public post list with a cursor, redirects, search, the cache key and the settings                                                 |
| `submitContact`, `submitNewsletter`, `requireHuman`                                                                                                          | The two public forms; check the captcha with `requireHuman` first                                                                     |
| `AppError`, `toErrorResponse`, `createLogger`, `ipRateKey`, `mediaKeyFromPath`                                                                               | Errors, logging, rate-limit keys and media paths                                                                                      |
| `siteTextsOf`                                                                                                                                                | The site texts (slogan, address, phone) in one language, the main language's where one is missing                                     |

A post page reads 8 statements: version, settings, post, tags, slugs, menus and the two neighbours.

## Exports (`./sandbox`)

The sample sites as plain data (`SAMPLES`, `SAMPLE_BUSINESS`, the `Sample*` types and the
`photoRef`, `categoryRef`, `listRef` placeholders), for renderers and previews. Every text has every
supported locale; rows are lists shown by `list-*` blocks.

## Exports (`./db`)

```ts
import { sql } from "drizzle-orm";
import { batchGuard, runGuarded, users } from "@pagewell/core/db";
import { createTestDb } from "@pagewell/core/testing";

const db = await createTestDb(); // in memory, every core table, no wrangler
const added = db.insert(users).values({ id: "u1", email: "a@example.com", displayName: "A", createdAt: "…" });
await runGuarded(db, [batchGuard(db, sql`1 = 0`), added]); // false: nothing was written
```

| Export                                                 | What it does                                                                                 |
| ------------------------------------------------------ | -------------------------------------------------------------------------------------------- |
| `Db`, `Schema`                                         | The database port: a Drizzle SQLite database with an all-or-nothing `batch`, no transactions |
| tables (`users`, `posts`, `pages`, …)                  | The core tables. Search is the FTS5 table `search_index` (raw SQL)                           |
| `runBatch`, `runGuarded`                               | One batch, all or nothing; `runGuarded` returns false when a guard stopped it                |
| `batchGuard`, `batchGuardWith`, `guardedUpdatedAt`     | Guards that roll a batch back when what the service read has changed                         |
| `inIds(column, ids)`                                   | `IN (…)` as one bound value, for long id lists                                               |
| `migrate(db, migrations, { scope })`, `coreMigrations` | Applies pending migrations, each as one batch, logged with a checksum in `pw_migrations`     |
| `syncSqliteDb(conn)`, `SyncSqlite`                     | A `Db` over a synchronous SQLite connection such as `node:sqlite`'s `DatabaseSync`           |

## Exports (`./testing`)

`createTestDb({ onQuery? })`: a fresh in-memory database with the core migrations applied and
foreign keys on; `onQuery` sees each statement after the migrations. `createTestDeps(config?)`:
`Deps` over such a database with a fixed clock, sequential ids and in-memory fakes, plus the
`queries` list for budget tests. Node only (it uses `node:sqlite`). Driver and migration
decisions: ADR 0015.

## Database changes

Change the schema in `src/db/schema/`, then run `pnpm --filter @pagewell/core db:generate`.
It writes the next file in `migrations/` and copies it into `src/db/migrations.gen.ts`.
Released migrations never change (ADR 0011); add a new one instead.

## Rules

- No `node:*`, Worker types, `hono` or adapter imports (a lint rule checks this).
- No interactive transactions: write with one `batch` (ADR 0015).
- Fakes are for tests; `memoryRateLimiter` also fits a single process.
