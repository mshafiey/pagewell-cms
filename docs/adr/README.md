# Architecture decision records

Each lasting design choice has one short record here (ADR 0001). Copy
[`0000-template.md`](0000-template.md) and take the next free number.

| ADR                                                         | Title                                                         | Status   |
| ----------------------------------------------------------- | ------------------------------------------------------------- | -------- |
| [0001](0001-record-decisions-as-adrs.md)                    | Record decisions as ADRs                                      | proposed |
| [0002](0002-licence-agpl-and-cla.md)                        | Licence AGPL-3.0 with a CLA                                   | proposed |
| [0003](0003-mcp-first-scope.md)                             | MCP-first CMS core: scope                                     | proposed |
| [0004](0004-ports-and-adapters.md)                          | Ports and adapters: no platform in core                       | proposed |
| [0005](0005-sqlite-only-v1.md)                              | SQLite dialect only in v1                                     | proposed |
| [0006](0006-package-layout.md)                              | Package layout and public API                                 | proposed |
| [0007](0007-ai-drafts-only.md)                              | AI can create and edit drafts only                            | proposed |
| [0008](0008-published-only-public-rendering.md)             | Public pages from published rows only                         | proposed |
| [0009](0009-validation-with-zod.md)                         | Validate all input with Zod; never store or render raw HTML   | proposed |
| [0010](0010-rtl-safe-styling-and-no-hard-coded-language.md) | RTL-safe styling and no hard-coded language                   | proposed |
| [0011](0011-release-and-versioning.md)                      | Build, release and versioning                                 | proposed |
| [0012](0012-security-baseline.md)                           | Security baseline                                             | proposed |
| [0013](0013-workspace-source-condition.md)                  | Workspace packages resolve to source in tests                 | proposed |
| [0014](0014-core-ports-and-fakes.md)                        | Core ports: where they live and how core stays platform-free  | proposed |
| [0015](0015-database-driver-and-baseline.md)                | Database: Node driver, batch contract and baseline migration  | proposed |
| [0016](0016-roles-and-permissions-in-code.md)               | Roles and permissions live in code                            | proposed |
| [0017](0017-services-take-deps.md)                          | Services take `Deps` built from the platform                  | proposed |
| [0018](0018-owner-setup-and-recovery-without-email.md)      | Owner setup and account recovery without email                | proposed |
| [0019](0019-external-one-time-login-link.md)                | External one-time sign-in link for a linked identity          | proposed |
| [0020](0020-password-cost-and-guessing-limits.md)           | Password hash cost and limits on guessing                     | proposed |
| [0021](0021-one-site-preview-applied-in-one-batch.md)       | One site preview, applied in one batch                        | proposed |
| [0022](0022-sandbox-samples-in-list-form.md)                | Sandbox samples live in core, written in list form            | proposed |
| [0023](0023-page-renderer-without-hono-html.md)             | The page renderer: pure, in `render`, with its own HTML tag   | proposed |
| [0024](0024-mcp-protocol-versions-and-stateless-handler.md) | MCP protocol versions and a stateless handler                 | proposed |
| [0025](0025-server-apps-and-request-info.md)                | Server apps, request info and HTTP security                   | proposed |
| [0026](0026-http-security-review-fixes.md)                  | HTTP security review: site origin, caller address, plain http | proposed |
| [0027](0027-node-adapter-and-outgoing-fetch.md)             | Node adapter and the outgoing-fetch port                      | proposed |
| [0028](0028-admin-app-build-and-serving.md)                 | The admin app: how it is built and served                     | proposed |
| [0029](0029-plugin-contract-v2-and-item-store.md)           | Plugin contract v2 and the generic item store                 | proposed |
| [0030](0030-plugin-visitor-forms.md)                        | Plugin visitor forms                                          | proposed |
| [0031](0031-plugin-blocks.md)                               | Plugin page blocks                                            | proposed |
| [0032](0032-plugin-themes.md)                               | Plugin themes                                                 | proposed |
| [0033](0033-plugin-jobs.md)                                 | Plugin jobs                                                   | proposed |
| [0034](0034-project-config-and-cli.md)                      | Project config and the pagewell command                       | proposed |
| [0035](0035-cloudflare-adapter.md)                          | The Cloudflare adapter                                        | proposed |
| [0036](0036-plugin-schema-screens.md)                       | Plugin schema screens                                         | proposed |
| [0037](0037-plugin-sandbox-samples.md)                      | Plugin sandbox samples                                        | proposed |
| [0038](0038-plugin-page-head-tags.md)                       | Plugin page-head tags                                         | proposed |
| [0039](0039-plugin-settings.md)                             | Plugin settings                                               | proposed |
| [0040](0040-responsive-photo-sizes.md)                      | Responsive photo sizes made in the browser                    | proposed |
| [0041](0041-guest-preview-links.md)                         | Guest preview links: a narrow exception for one draft         | proposed |
| [0042](0042-plugin-public-pages.md)                         | Public pages for plugin content types                         | proposed |
| [0043](0043-plugin-form-switch-and-limit.md)                | A plugin form's own switch and hourly limit                   | proposed |
| [0044](0044-ai-design-tools-know-plugin-blocks.md)          | AI design tools know plugin blocks and themes                 | proposed |
| [0045](0045-list-and-group-inputs-in-schema-forms.md)       | List and group inputs in schema forms                         | proposed |
| [0046](0046-plugin-page-filter-from-settings.md)            | A plugin page filter from settings                            | proposed |
| [0047](0047-block-data-loaders.md)                          | Block-data loaders                                            | proposed |
| [0048](0048-post-drafts-from-plugins.md)                    | Post drafts from plugins                                      | proposed |
| [0049](0049-plugin-structured-data.md)                      | Plugin structured data (JSON-LD) on live pages                | proposed |
| [0050](0050-plugin-form-inboxes.md)                         | Plugin form inboxes                                           | proposed |
| [0051](0051-visitor-photos-with-plugin-forms.md)            | Visitor photos with plugin forms                              | proposed |
| [0052](0052-plugin-fields-on-posts.md)                      | Plugin fields on core posts                                   | proposed |
| [0053](0053-run-a-site-from-a-core-commit.md)               | Run a site from a pinned core commit                          | proposed |
| [0054](0054-plugin-sample-pages-and-posts.md)               | Plugin sample pages and posts                                 | proposed |
| [0055](0055-claim-inbox-entries.md)                         | Claim inbox entries and link their post drafts atomically     | proposed |
| [0056](0056-plugin-post-fields-on-live-pages.md)            | Plugin post fields on live pages                              | proposed |
| [0057](0057-seo-state-for-the-ai.md)                        | The SEO state is visible to the owner's AI                    | proposed |
| [0058](0058-seo-always-on-for-plugin-pages.md)              | SEO is always on for plugin pages                             | proposed |
| [0059](0059-language-aware-plugin-texts.md)                 | Language-aware plugin texts                                   | accepted |
| [0060](0060-per-language-theme-words.md)                    | Per-language theme words                                      | accepted |
| [0061](0061-guest-answer-links.md)                          | Guest answer links                                            | accepted |
| [0062](0062-published-items-feed.md)                        | Published-items feed                                          | accepted |
| [0063](0063-signed-webhook.md)                              | Signed webhook for live changes                               | accepted |
| [0064](0064-links-between-plugin-samples.md)                | Links between plugin samples                                  | accepted |
| [0065](0065-purge-by-inbox-status.md)                       | Purge by inbox status                                         | accepted |
| [0066](0066-plugin-sample-photos.md)                        | Plugin sample photos                                          | accepted |
| [0067](0067-post-editor-on-the-browser.md)                  | Post editor on the browser's own editing                      | accepted |
| [0068](0068-players-on-plugin-pages.md)                     | Players on plugin pages                                       | accepted |
| [0069](0069-website-preview-frame.md)                       | Website preview in a frame without scripts                    | accepted |
| [0070](0070-guest-answers-for-plugins.md)                   | Guest answers for plugins                                     | accepted |
| [0071](0071-samples-package.md)                             | Sample sites in their own package                             | accepted |
| [0072](0072-checked-version.md)                             | Only the version somebody saw goes live or is replaced        | accepted |
| [0073](0073-one-profile-to-edit-by-hand.md)                 | A person edits the waiting draft, else the live profile       | accepted |
| [0074](0074-section-forms-from-the-block-schemas.md)        | Forms for sections come from the block schemas                | accepted |
| [0076](0076-site-icon-and-own-files.md)                     | The site's icon and its own files                             | accepted |
| [0077](0077-plugin-item-trash.md)                           | Trash for plugin items                                        | accepted |
| [0078](0078-start-on-a-node-host.md)                        | Run a site on a Node host with `pagewell start`               | accepted |
| [0079](0079-plugin-item-versions.md)                        | Older versions of plugin items                                | accepted |
| [0080](0080-rules-of-a-content-type.md)                     | A content type gives its own publish and field rules          | accepted |
| [0081](0081-visitor-numbers-with-consent.md)                | Visitor numbers as a plugin, with consent for Google          | accepted |
| [0082](0082-import-a-site-from-an-export-file.md)           | Fill an empty site from an export file                        | accepted |
| [0083](0083-giving-other-people-access.md)                  | Who gives other people access, and when                       | accepted |
| [0084](0084-go-live-from-github.md)                         | The owner puts a Cloudflare site online from GitHub           | accepted |
| [0085](0085-jobs-under-the-query-budget.md)                 | Every jobs run stays under the query budget                   | accepted |
| [0086](0086-photo-fields-on-schema-screens.md)              | Photo fields on schema screens                                | accepted |
| [0087](0087-plugin-form-on-an-item-page.md)                 | A plugin's visitor form on its item page                      | accepted |
| [0088](0088-read-items-by-id.md)                            | Read many items by id in one query                            | accepted |
| [0089](0089-form-fields-follow-a-setting.md)                | A form field follows a plugin setting                         | proposed |
| [0090](0090-many-sites-in-one-repo.md)                      | One repo, many sites on Cloudflare                            | proposed |
| [0091](0091-commands-for-the-sites-of-a-repo.md)            | Commands for the sites of a repo                              | proposed |
| [0092](0092-several-sites-in-one-account.md)                | Several sites in one Cloudflare account, with own domains     | proposed |
| [0093](0093-plugin-form-in-a-section.md)                    | A plugin's visitor form in a page section                     | proposed |
| [0094](0094-the-look-of-the-admin.md)                       | The look of the admin                                         | proposed |
| [0095](0095-the-screens-of-the-first-pagewell.md)           | The screens of the first Pagewell in the admin                | accepted |
| [0096](0096-sign-in-links-by-email.md)                      | Sign-in links by email, with Brevo or Resend                  | proposed |
| [0097](0097-every-screen-as-in-the-first-pagewell.md)       | Every screen as in the first Pagewell                         | proposed |
| [0098](0098-photos-and-no-name-in-a-plugin-form.md)         | Photos and "without my name" in a plugin's drawn form         | proposed |
| [0099](0099-sample-categories-and-tags-of-a-plugin.md)      | Sample categories and tags of a plugin                        | proposed |
| [0100](0100-the-admin-at-its-own-address.md)                | The admin at its own address                                  | proposed |
| [0101](0101-ai-notes-on-plugin-items.md)                    | One AI note for each plugin item                              | accepted |
| [0102](0102-pages-an-app-draws-itself.md)                   | Pages an app draws itself, inside the admin                   | accepted |
| [0103](0103-an-app-closes-a-page-for-search-engines.md)     | An app closes single pages for search engines                 | accepted |
| [0104](0104-search-engines-hear-of-each-change.md)          | Search engines hear of each change                            | accepted |
| [0105](0105-numbers-of-an-app-on-the-first-screen.md)       | Numbers of an app on the first screen                         | accepted |
| [0106](0106-lists-a-visitor-narrows.md)                     | Lists a visitor narrows                                       | proposed |
| [0107](0107-copies-of-a-photo-made-on-the-server.md)        | Copies of a photo made on the server                          | proposed |
| [0108](0108-counts-of-a-list-are-kept.md)                   | Counts of a list are kept until the site changes              | proposed |
| [0109](0109-featured-posts.md)                              | Featured posts                                                | proposed |
| [0110](0110-items-of-a-choice-are-kept.md)                  | The items of a visitor's choice are kept                      | proposed |
| [0111](0111-rows-read-stay-flat-as-a-site-grows.md)         | Rows read stay flat as a site grows                           | proposed |
