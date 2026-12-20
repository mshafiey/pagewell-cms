# @pagewell/schemas

Zod schemas and their inferred types: the single source of truth for every input Pagewell
takes, from the admin API, MCP tools, forms and config. Depends only on `zod`. Runs on Node,
Workers and in the browser.

```ts
import { HrefSchema, RichTextDocSchema, toJsonSchema } from "@pagewell/schemas";

HrefSchema.safeParse("javascript:alert(1)").success; // false
RichTextDocSchema.parse({ type: "doc", content: [] }); // a rich text tree, never HTML
toJsonSchema(RichTextDocSchema); // JSON Schema for an MCP tool input
```

## Exports (`.`)

| Area        | Exports                                                                                                                                                                                                                                                                          |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Common      | `LocaleSchema`, `SlugSchema`, `IdSchema`, `IdParamSchema`, `DateTimeSchema`, `ContentStatusSchema`, `PathSchema`, `HrefSchema`; builders `requiredText`, `optionalText`, `multilineText`, `perLocale`, `translations`, `cappedRecord`, `uniqueIds`, `wordsField`, `isWordsField` |
| Pagination  | `PaginationQuerySchema`, `MAX_PAGE_SIZE` (keyset cursor, no offsets)                                                                                                                                                                                                             |
| Rich text   | `RichTextDocSchema`, `RichTextMarkSchema`, `RichTextNode`, `RICH_TEXT_LIMITS`, `CALLOUT_KINDS`                                                                                                                                                                                   |
| Embeds      | `EMBED_SERVICES` (the allow-list), `embedFromLink`, `embedPlayer`, `EmbedLinkSchema`, `EMBED_FRAME_HOSTS` (for CSP), `EMBED_ID_PATTERN`                                                                                                                                          |
| Media       | `MediaSchema`, `CreateMediaInputSchema`, `UpdateMediaInputSchema`, `MediaUploadQuerySchema`, `MediaListQuerySchema`, MIME, size and variant limits, `variantKey`, `variantWidthsFor`                                                                                             |
| Users       | `UserSchema`, `RoleSchema`, `PermissionSchema`, `EmailSchema`, `DisplayNameSchema`, create, update and role-change inputs                                                                                                                                                        |
| Sign-in     | `LoginInputSchema`, `NewPasswordSchema`, link-token, TOTP and passkey inputs, `LoginResult`                                                                                                                                                                                      |
| MCP OAuth   | `RedirectUriSchema`, `OAuthClientRegistrationSchema`, `OAuthAuthorizeRequestSchema`, `OAuthTokenRequestSchema`, `MCP_SCOPE`                                                                                                                                                      |
| Blocks      | `BlockSchema` (the closed union of core page sections; kinds in `BlockSchema.options`), `BlockEnvelopeSchema`, `mapBlockFields`, `BLOCK_LINE_KEYS`, chart limits and `pieTooBig`                                                                                                 |
| Pages       | `PageSchema`, create and update inputs, `PageBlockChangeSchema` (change one block by id), `PageListQuerySchema`                                                                                                                                                                  |
| Posts       | `PostSchema`, create and update inputs, `PostListQuerySchema`, `PostTransitionInputSchema`, revisions, counts, `ReviewNoteSchema`                                                                                                                                                |
| Lists       | `ListSchema` (prices, hours, people, questions, numbers, timeline, steps, reviews), `LIST_CHANGES`, `listWordsIn`, `listNameIn`                                                                                                                                                  |
| Navigation  | `MenuSchema`, `MenuTargetSchema` (by id, so slug changes never break links), `RedirectSchema` (internal targets only), categories and tags                                                                                                                                       |
| Site        | `SettingsSchema` and update inputs, `BrandSchema` (look, opening hours, time zone), `ThemeSchema`, `SiteDataSchema` (what themes and the AI read), `SiteSetupInputSchema`, sandbox presets, export parts                                                                         |
| Preview     | `SiteChangeSchema`, `ChangeSiteInputSchema`, `parseSitePartKey`: the test preview where the whole site is changed before a person applies it                                                                                                                                     |
| Review      | `ApprovalItemSchema`, `ReviewChangesSchema`, `PendingReviewSchema`, AI proposals (`ProposalSchema`), `BusinessProfileSchema` (Business and voice), notes for the AI                                                                                                              |
| MCP tools   | Tool inputs that are not a plain core input: drafts with Markdown bodies, single-block page changes, submit for review, uploads, site data, theme and website tools                                                                                                              |
| Public      | `ContactSubmitSchema`, `NewsletterSubmitSchema` (with `captchaToken`), public search and post list queries, visitor messages                                                                                                                                                     |
| Plugins     | `PluginIdSchema`, `PluginManifestSchema`, `PluginStateSchema`, `PluginAboutSchema`, `PluginInfoSchema`                                                                                                                                                                           |
| Audit log   | `AuditEntrySchema`, `AuditActionSchema`, `AuditListQuerySchema`                                                                                                                                                                                                                  |
| JSON Schema | `toJsonSchema(schema)`: tool input schema for MCP `tools/list`                                                                                                                                                                                                                   |

Every schema has a matching type: `type Media = z.infer<typeof MediaSchema>`.

## Rules

- Text fields refuse control and invisible format characters (bidi overrides), but keep
  ZWNJ, ZWJ, LRM and RLM, which Persian and other scripts need.
- Links allow a site path, `https?://` without user info, or `tel:` digits. Nothing else.
- Rich text is a JSON tree with allow-listed node types, marks and attrs, and size limits
  checked before parsing. HTML is never stored.
- Embeds come only from the services in `EMBED_SERVICES`; adding one is one entry there.
- `LocaleSchema` is the only list of language codes here and must match `LOCALES` in
  `@pagewell/i18n` (a test checks it). Code asks for locales; it never names one (ADR 0010).
