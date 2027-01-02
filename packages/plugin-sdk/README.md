# @pagewell/plugin-sdk

What a Pagewell plugin imports. A business repo adds content types, routes, MCP tools, guides and
hooks as a plugin, without changing core. The contract lives in `@pagewell/core/plugins`; this
package re-exports it and adds test helpers (ADR 0029).

```ts
import { definePlugin, publishItem, saveItemDraft } from "@pagewell/plugin-sdk";
import { LocaleSchema, SlugSchema } from "@pagewell/schemas";
import { z } from "zod";

const Fields = z.strictObject({ question: z.string().min(1), answer: z.string().min(1) });

export const faq = definePlugin({
  id: "faq",
  version: "1.0.0",
  requires: "^0.1.0",
  plan: "free",
  about: {
    name: "Questions and answers",
    what: "Common questions.",
    adds: "a questions list.",
    icon: "help",
  },
  permissions: [
    { permission: "faq:edit_draft", roles: ["owner", "admin", "editor", "ai_assistant"] },
    { permission: "faq:publish", roles: ["owner", "admin", "editor"] },
  ],
  setup(ctx) {
    const question = ctx.contentTypes.register({
      name: "question",
      label: "Questions",
      fields: Fields,
      edit: "faq:edit_draft",
      publish: "faq:publish",
    });
    ctx.routes.public({
      path: "/questions",
      async handler({ query, read }) {
        const locale = LocaleSchema.safeParse(query.get("locale"));
        return locale.success ? { items: await read.items(question, locale.data) } : null;
      },
    });
    ctx.mcp.tool({
      name: "create_question_draft", // clients see `faq_create_question_draft`
      description: "Drafts a question with its answer. A person publishes it.",
      input: z.strictObject({ locale: LocaleSchema, slug: SlugSchema, ...Fields.shape }),
      permission: "faq:edit_draft",
      handler: ({ locale, slug, ...data }, { deps, actor }) =>
        saveItemDraft(deps, actor, question, { locale, slug, data }),
    });
  },
});
```

The full example with public pages, an admin publish route, a guide, a page block, a theme, a job,
settings and a visitor form is
`src/faq-example.test-utils.ts`.

## How to use in a business repo

Until the core is on npm, a business repo pins one core commit (ADR 0053).

- **Tests and typecheck** can use git dependencies of that commit
  (`github:mshafiey/pagewell-cms#<sha>&path:/packages/<name>`) with the `@pagewell/source`
  condition: Vitest `ssr.resolve.conditions` + `ssr.noExternal: [/^@pagewell\//]`, TypeScript
  `customConditions`.
- **A running site** needs built packages. Check the commit out into a git-ignored `.core/` and
  build it with the core's own commands, then link it:

```sh
git init .core && git -C .core fetch --depth=1 https://github.com/mshafiey/pagewell-cms.git <sha>
git -C .core checkout FETCH_HEAD
pnpm -C .core install --frozen-lockfile && pnpm -C .core build
pnpm install
```

```yaml
# pnpm-workspace.yaml
packages: [plugins/*, site]
catalog:
  "@pagewell/core": "link:./.core/packages/core" # one line per @pagewell package you use
```

- The site is a package with `pagewell.config.ts` (`platform: "node"`, your plugins) and
  `"dev": "pagewell dev"`; it depends on `@pagewell/cli`, `adapter-node`, `server`, `assets` and
  `core`. `pnpm --filter <site> dev` prints the addresses and the one-time owner link.
- Build your plugins too (`tsc` to `dist/`, `"import": "./dist/index.js"`, keep
  `"@pagewell/source": "./src/index.ts"` for tests): Node runs the `.ts` config file, not `.ts`
  imports that end in `.js`.

## Public pages

A content type gets visitor pages with `page` in `contentTypes.register` (ADR 0042):

```ts
page: {
  base: "questions", // `/<locale>/questions/<slug>/`
  view: ({ item }) => ({
    title: item.data.question, // at most 70 characters
    description: item.data.answer.slice(0, 160), // what search results show
    data: { answer: item.data.answer },
  }),
  template: `<article><h1>{{item.title}}</h1><p>{{item.answer}}</p></article>`,
  list: { title: (locale) => TITLES[locale], card: (item) => ({ question: item.data.question }),
    template: `<ul>{{#items}}<li><a href="{{url}}">{{question}}</a></li>{{/items}}</ul>{{>pw.pager}}` },
  search: (data) => ({ title: data.question, text: data.answer }),
},
```

- Only published items, only while the plugin is on; a draft is a 404. The page cache is cleared on
  every publish and unpublish.
- `view` returns only what visitors may see. The theme draws `item` with the theme rules: text is
  escaped, a field ending in `Html` is dropped, a rich-text field `x` becomes `xHtml`, an object with
  a `mediaId` gets its `photo` (with `srcset`: the stored copies of 240, 480, 960 and 1600 px and the photo itself; print it with
  `{{>pw.picture}}`, or `{{>pw.pictureHalf}}`, `{{>pw.pictureCard}}` or `{{>pw.pictureSmall}}` for a smaller place, or write your own
  `<img src="{{url}}" srcset="{{srcset}}" sizes="...">` with the width of your place), and a `url` or `href` stays only as a site path or an
  http(s) link. An `alt` next to the `mediaId` (pick the page's language in `view`) wins over the
  media library's alt text; without one the library's alt in the page's language is used. `title`, `description` and `image` (a media id) fill the SEO and Open Graph tags.
- A video or sound: give the link as `playerLink` in the view data (one, or one per object of a list) and print
  `{{playerHtml}}`. It is a click-to-load player in the page's language; it is empty for a link that
  `embedFromLink` of `@pagewell/schemas` does not know. Check the field with `EmbedLinkSchema` (ADR 0068).
- Keep one photo id in a text field named `mediaId`, or ending in `MediaId` (`coverMediaId`; use such a name for
  nothing else). Core then refuses an AI draft that names a photo the library does not have. The photo's uses
  name the item, and the AI cannot change its alt text while the item is live.
- `view` may read other published items with `read` (`item`, `list` with `where`, `count`, `byIds`),
  at most 4 times. `itemLocale: "main"` is for items that hold every language, saved in the main one.
- A page or post can no longer take `<base>` as its slug (a save is refused); a page that had it before
  the plugin came keeps it, and the AI is warned. Pick a base an owner would not use as a page slug.
- The theme's own `item-<base>.html` and `items-<base>.html` win over the plugin's templates. The list
  shows `perPage` items (at most 50, default 12) at `/<locale>/<base>/` and `/<locale>/<base>/<n>/`.
- `list.find` lets visitors narrow and sort the list by its address, such as `/en/faq/?topic=price&sort=question`: `params` names what an
  address may carry, `choose({ asked, read, settings })` answers `{ chosen, where, order }` for the values it knows, and `more` gives the
  template its filters as `find` (`read.values` counts them). Such a page is never stored and is `noindex`. Links in `find` are
  full paths (`/en/faq/?topic=price`). `read` does not know the page's own `filter`: pass `filter` on to `values` and `count`, or a number
  tells of hidden items. Tell the AI the addresses in the plugin's guide.
- `list.card(item, locale, { settings })` reads your settings like `view` does, so a card and the item's own page
  follow the same switch (for example, whether prices show). Pure and quick, no reads.
- `filter({ settings })` decides from your settings which published items have pages: return
  `{ field, equals }` or `{ field, not }` on a top-level field (e.g. `{ field: "status", not: "sold" }`
  while a "hide sold" setting is on), or `null` for all. The rule runs in the query of the item page,
  the list (its count and pager), the sitemap and site search, so they always agree.
- Every item page is in the sitemap. To leave a type out, say why: `sitemap: { off: "Each work repeats its
  gallery page." }` (10 to 200 characters); `false` fails the start (ADR 0058).
- `closedForSearch({ db, locale, locales, slug, settings })` keeps single pages from search engines until they
  are ready, for example while a text is missing: return the slugs of those published items (ADR 0103). Visitors see
  the pages as before; core adds `noindex` and leaves them out of the sitemap. Ask only published rows, in one quick
  query, and only for `slug` when it is given. Tell the owner and the AI what is missing (an admin page, a tool, a guide).
- `feed(data, locale)` puts the type in the published-items feed (`/api/public/feed`, ADR 0062), which
  other sites and apps read: return `{ title, summary?, image? }` (`image` is a media id) with only what
  the item's page shows, or `null` to leave an item out. Pure and quick, no reads. No `feed`: not in it.
  Titles up to 200 characters, summaries up to 500; a `feed` that throws or gives more drops the item.
- `base` is lowercase letters, digits and hyphens, not a core word (`category`, `search`, …) and not
  used by another content type; a clash fails the start. While the plugin is on, its list wins over a
  core page with the same slug.

## SEO is always on

Core draws every page head (title, description, canonical address, languages, Open Graph, JSON-LD) from
what your `view` gives, so a plugin never writes them (ADR 0058). Your part is checked in your tests:

```ts
import { checkSeo, testPlugin } from "@pagewell/plugin-sdk/testing";

it("keeps the SEO rules", async () => {
  expect(await checkSeo(await testPlugin(myPlugin))).toEqual([]);
});
```

`checkSeo` draws each sample item (`samples.add`) of each page type in every language and names what is
missing: a `title` of 1 to 70 characters, a `description` of at most 160, structured data that fits,
and samples to check. Every public page type of a plugin runs it.

## Structured data

`page.structuredData({ item, view, locale, url, imageUrl, settings })` on a content type, and
`ctx.structuredData.posts(({ post, locale, url, imageUrl, fields, settings }) => …)` for core posts (once
per plugin; `fields` is your own post fields of the live post, or `null`), return a schema.org node such as `{ "@type": "VisualArtwork", artMedium: "Oil" }` or
`null` (ADR 0049). It goes on the page's `Article` node: your `@type` and extra properties, while
core's title, address, date, image and writer win. Only live pages get it, never a guest preview.

- The node is plain data: a `@type`, property names (no `@context` or `@id`), text, numbers,
  yes/no and lists, at most three levels and 8000 characters; addresses are absolute http(s).
  A node that throws or does not fit is dropped and logged; the page keeps core's node.
- Return only what the page shows: never a value a setting hides (a price, an account).
- For posts, the first plugin that is on and returns a node is used.
- `@type` may be a list of up to three types that are all true of the page, for example `["VisualArtwork", "Product"]`.

## Page blocks

`ctx.blocks.add({ name, label, description, fields, sample, template, css })` adds a section kind
`<id>-<name>` that pages can hold. `fields` checks its data on every page save; `template` (theme syntax)
and `css` (logical properties only) draw it unless the site's theme has its own `section-<kind>.html`.
While the plugin is off, its sections show nothing (ADR 0031). `description` (one line, at most 200
characters) and `sample` (one `data` object `fields` accepts, checked at start) are what the AI's design
tools show: the "pages" guide and `get_theme` list the block with its fields (ADR 0044).

### Block-data loaders

A block can fill itself from published content when its page is drawn (ADR 0047):

```ts
load: {
  adds: "posts: the newest posts of the section's category (title, url, date, photo)",
  run: async ({ data, read }) => ({ posts: await read.posts({ categoryId: data.categoryId, limit: 4 }) }),
},
```

`read` has the item reader and `posts` (`featured: true` for only the posts marked as featured), `postsByCategory` (many sections in one query) and `postsByIds`
(posts an editor picked), published only, in the page's language. All loaders of a page share
`BLOCK_LOAD_READS` (6) reads; a loader that throws or reads too much leaves its section its own fields.
The result joins the section's fields with the item-view rules (text escaped, links checked, a `mediaId`
gets its `photo`). `adds` tells the AI's design tools which fields the loader fills in.

### A form in a section

A block may show one of the plugin's visitor forms on any page (ADR 0093). `form` returns the same view as
[a form on an item page](#a-form-on-an-item-page), and the template prints `{{formHtml}}`:

```ts
form: ({ locale }) => ({
  name: "tip",
  inputs: [
    { name: "what", label: WORDS[locale].what, kind: "textarea", required: true },
    { name: "email", label: WORDS[locale].email, kind: "email" },
  ],
  hidden: { locale },
  button: WORDS[locale].send,
  thanks: WORDS[locale].thanks,
  error: WORDS[locale].error,
}),
```

It gets the section's `data`, the page's `locale` and `settings`. Return `null` for no form. While the form's
`enabledBy` setting is off the section has no form, and a field whose `fieldsEnabledBy` setting is off is left out.

## Themes

`ctx.themes.add({ name, theme, description })` ships a whole theme, checked at start like any theme
(logical CSS properties only). Core serves `POST /api/admin/plugins/<id>/themes/<name>`, which puts it in
the site preview; a person makes it live with Apply (ADR 0032). `description` is optional: one line that
`get_theme` shows the AI next to the theme's id and name (ADR 0044).

## Jobs

`ctx.jobs.add({ name, every: "run" | "week", run(deps) })` adds background work to the server's jobs
runner: `run` on every call (every few minutes; keep it small), `week` once a week. A job runs only
while the plugin is on and never gets the server secret (ADR 0033).

## Own tables

`migrations` creates the plugin's own tables; every name starts with `<prefix>_`. Put a line
`--> statement-breakpoint` between two statements:

```ts
migrations: [
  {
    id: "0001_tips",
    sql: `CREATE TABLE newsroom_tips (id TEXT PRIMARY KEY, data TEXT NOT NULL, ip_hash TEXT NOT NULL, created_at TEXT NOT NULL);
--> statement-breakpoint
CREATE INDEX newsroom_tips_sender ON newsroom_tips (ip_hash, created_at);`,
  },
];
```

A database driver runs one statement at a time, so without the line the start fails, and so does a test
with `testPlugin`. A migration that ran on a site never changes, not even its spaces: add a new one.

## Visitor forms

`ctx.forms.public({ name, fields, table, maxBytes })` takes visitors' entries at
`POST /api/public/plugins/<id>/forms/<name>` as `{ fields, captchaToken }`. Core checks the size,
the Origin, the captcha, a hidden trap field and an hourly limit per sender, then stores the
parsed `fields` in `table`: a `<prefix>_*` table your migration creates with `id`, `data`,
`ip_hash` and `created_at` columns. Read entries with `listFormEntries(deps, form)`; remove old ones with
`purgeFormEntries(deps, form, days)` from a weekly job (ADR 0030).

Two optional keys (ADR 0043): `enabledBy: "tipFormOn"` names a boolean field of your `settings`; while
it is false the form is a 404 and stores nothing, and `form.isOpen(call.settings(MySettings))` tells a
page whether to show it. `perHour: 3` lowers the entries one sender may leave an hour (1 to 5, the core
limit). The start fails for a field that is not a boolean setting or a `perHour` out of range.

`fieldsEnabledBy: { email: "tipAskEmail" }` does the same for one optional field (ADR 0089): while the
setting is false, an entry with that field is refused and nothing is stored. Leave the input out of the page then.

### A form on an item page

An item page's `view` may return `form` (ADR 0087): the `name` of one of your forms, its `inputs` (`text`,
`email`, `tel`, `textarea`, `choice` with `choices`, or `check`, which sends `true`; at most 20), `hidden`
values sent with them (the item's slug, the page's language), and the `button`, `thanks` and `error` words in
the page's language. Core draws it as `item.formHtml` with the trap field, the bot check and `/forms.js`,
which sends the filled inputs as `fields`; your template prints `{{item.formHtml}}`. A name you have no form
of, or a wrong input name, draws no form.

Two parts are optional, in a section too (ADR 0098). `photos: { label, hint, max, maxBytes }` adds a photo input, for a
form with `photos`: give the same numbers. `anonymous: { label, inputs: ["name", "email"] }` puts these inputs behind a
tick such as "Send without my name"; ticked, they are hidden and not sent.

```ts
view: ({ item, locale }) => ({
  title: item.data.title,
  data: { title: item.data.title },
  form: {
    name: "enquiry",
    inputs: [{ name: "email", label: "Your email", kind: "email", required: true }],
    hidden: { artwork: item.slug, locale },
    button: "Send",
    thanks: "Thank you, we will answer soon.",
    error: "Could not send. Please try again.",
  },
}),
```

### Form inboxes

Give a form an `inbox` and core serves its entries to the admin panel at `/apps/<id>/inbox/<form>` (ADR 0050):

```ts
ctx.forms.public({
  name: "tip",
  fields: TipFields,
  table: "newsroom_tips",
  inbox: {
    label: "Reader tips",
    permission: "newsroom:read_tips",
    statuses: ["new", "used", "dismissed"], // a new entry gets the first
    fields: screenFields(TipFields), // what an entry shows
    post: {
      status: "used",
      draft: (tip) => ({
        translations: [{ locale: tip.locale, title: tip.place ?? "Tip", bodyText: tip.what }],
      }),
    },
  },
});
```

The table needs `status TEXT NOT NULL` (and `post_id TEXT` with `post`). People with the permission list
entries, change their status and, with `post`, make one post draft per entry; the AI never reaches the
inbox routes. `GET /inbox/<form>/entries` takes `status`, `limit` (1 to 50, default 20) and `cursor` (the
`nextCursor` of the page before). With `photos` on the form, the inbox shows an entry's photos to people who also have
the form's photo permission (names in `photos`, files from the photo route; ADR 0051); never the AI. In plugin code, `listInboxEntries(deps, form, { status })`, `getInboxEntry` and
`setInboxStatus` read and change entries without SQL (the list: the newest 100 at most). The AI sees entries only through an MCP tool the
plugin writes, with the fields it may see.

To keep entries for a time after they are done, add a `status_at TEXT` column (ADR 0065): core writes the
time of each status change there, and `purgeFormEntries(deps, form, 90, { status: "closed" })` in a weekly
job removes entries that have been closed for 90 days. Entries in other statuses stay.
An entry without a time counts from its arrival, so when you add the column to a table that already has
entries, fill it in the same migration (for example with the day of the change). Change a status only
through these helpers: your own `UPDATE` does not write the time.

For a change two calls may make at once, use the conditional helpers (ADR 0055).
`claimInboxEntry(deps, actor, form, id, { from: "new", to: "used" })` wins only while the entry still has
`from` and returns `null` otherwise. `draftFromInboxEntry(deps, actor, form, id, { from, to, draft })`
claims the entry, makes the post draft from `draft(data)` and keeps its id on the entry (`postId`), so
the inbox screen shows the link and nobody makes a second draft; it returns `null` when another call
won, and gives the entry back when the draft is refused. Use it in an MCP tool like "draft from tip".

## Post drafts

`createPostDraft(deps, actor, input)` makes a core post draft from the plugin's own data, e.g. a reader's
tip (ADR 0048). `input` has `categoryId`, `tagIds`, `coverMediaId` (media library ids) and `translations`
with `locale`, `title`, optional `slug` and `summary`, and `bodyText` (plain text; blank lines part
paragraphs) or `body` (rich text). It is always a draft: the actor needs `posts:create`, and a person
publishes it. Without `slug` one is made from the title (a short ending when it is taken). An MCP tool
may call it; the AI then sees the post with `list_posts` and `get_post` like any draft.

### Photos with a form

`photos: { max: 2, maxBytes: 2_000_000, permission: "newsroom:read_tips" }` lets visitors send up to
`max` (1 to 3) photos with an entry (ADR 0051). The page sends `multipart/form-data`: a `payload` part
with the usual `{ fields, captchaToken }` JSON and `photo` files. Core keeps JPEG, PNG and WebP only
(checked by their bytes), removes location and camera data, and stores them privately under
`plugins/<prefix>/<form>/`, never in the media library. The table needs a `photos TEXT` column;
`listFormEntries` gives each entry's `photos` (names), people with `permission` see one at
`GET /api/admin/plugins/<id>/forms/<form>/photos/<name>`, and `purgeFormEntries(deps, form, days)`
removes the photos with their entries. The entry counts once for the hourly limit.

## Items: check, then change

An item's `updatedAt` names its version. A draft can change between the moment you read it and the
moment you write, so name the version you read as `baseRevision` (ADR 0072):

```ts
const item = await getItem(deps, actor, question, id);
assertReady(item.data); // your own check
await publishItem(deps, actor, question, id, item.updatedAt); // the 5th argument: baseRevision

const { locale, slug, updatedAt: baseRevision } = item;
const data = { ...item.data, answer };
await saveItemDraft(deps, actor, question, { id, locale, slug, data, baseRevision });
```

When the draft changed since, the call throws an `AppError` with the code `conflict` and nothing happens:
nothing goes live or is saved, guest links stay and no hook runs. Read the item again and repeat your
check. Without `baseRevision` the call takes the draft as it is now. Each save and publish gives a new
`updatedAt`; use the one in the answer for your next call. An MCP tool that edits items should take
`baseRevision` in its input, so the AI never overwrites a person's edit.

To check many items before one step (the works of a collection), read them with `getItems(deps, actor, type,
ids)`: one query for up to `ITEMS_BY_ID_MAX` (90) ids, in the order given, without the trash, other types and
unknown ids. A loop of `getItem` is one query per item and can pass the 50 queries of a Cloudflare request.

## Items: your own rules

A content type can refuse a publish and keep fields that only your code writes. Core applies both to every save and
publish: the schema screens, your routes, your tools (ADR 0080).

```ts
const RecipeWords = z.strictObject({ title: z.string().min(1).max(100) });
const RecipeFields = RecipeWords.extend({ tastedBy: z.string().max(64).optional() });

// in setup(ctx)
const recipe = ctx.contentTypes.register({
  name: "recipe",
  label: "Recipes",
  fields: RecipeFields,
  edit: "recipes:edit_draft",
  publish: "recipes:publish",
  serverFields: ["tastedBy"],
  serverFieldsOnSave: () => [], // a new draft must be tasted again
  checkPublish: ({ item }) => (item.data.tastedBy ? [] : ["nobody tasted this recipe"]),
});
ctx.screens.add({ name: "recipes", label: "Recipes", type: recipe, fields: screenFields(RecipeWords) });
ctx.routes.admin({
  method: "POST",
  path: "/recipes/:id/taste",
  permission: "recipes:publish",
  input: z.strictObject({ baseRevision: z.iso.datetime() }),
  async handler({ input, params, deps, actor }) {
    const { id, locale, slug, data } = await getItem(deps, actor, recipe, params.id ?? "");
    const draft = { id, locale, slug, data, baseRevision: input.baseRevision };
    return saveItemDraft(deps, actor, recipe, draft, { tastedBy: actor.userId });
  },
});
```

**A sign-off takes `baseRevision` from the request:** the `updatedAt` of the version the person had on the screen. With
the one you read in the route, words somebody changed a moment ago would be signed off unseen.

`checkPublish({ deps, actor, item })`

- It answers a list of short reasons; the person reads them and nothing goes live. An empty list lets the item go live.
  Any other answer is an error, and nothing goes live then or when it throws. It only reads.
- `item` is the version that would go live, as it is stored; a save meanwhile is a `conflict`. Your schema of today did
  not check `item.data`, so any field may be missing.
- A person can still change the address and language of a draft. If they matter for your sign-off, store them with it
  and compare `item.slug` and `item.locale` here.
- The samples of `ctx.samples` go live in the sandbox without this check.

`serverFields` (top-level fields)

- A value for one in the input of `saveItemDraft` is ignored and the stored one stays. Your code writes them with the
  last argument (`undefined` clears one). That is refused for the AI. Never pass on a value from a request unchecked.
- Your schema must take data without them: make them optional. "Missing" must be the safe state, "not signed off". A
  stored value that your schema refuses or changes after an update is dropped at the next save. A schema default for a
  missing one is not stored.
- They hold plain JSON values: write a date as text, not as a `Date`. Give your schema no rule that compares one with
  another field: put such a rule in `checkPublish`.
- When a field becomes server-only in an update, give it a new name: what people typed in the old one would count.
- Write a value as your schema gives it back (trimmed, with its defaults), or the save throws.
- Leave them out of a screen's `fields`; the start fails otherwise.

`serverFieldsOnSave(stored, draft)`

- It answers the names of the stored fields a new draft keeps; without it they all stay. It can keep or drop a field,
  not change it. `draft` is the new data without these fields. It runs for the AI's saves too.

## Items: the trash

A person with the type's `publish` permission moves an item to the trash, puts it back or deletes it for good
(ADR 0077); the AI never does. The schema screens do this, and your own routes can call `trashItem`,
`restoreItem`, `deleteItemForever` and `listTrashedItems`. A live item is refused: call `unpublishItem` first.

In the trash an item is out of `listItems`, `getItem` answers `not_found`, a save or publish is a `conflict`,
its guest links have ended and its slug stays taken. The weekly job deletes it after 30 days. If your plugin
keeps own rows for an item, listen to `item:afterChange` and check `getItem`; the weekly job sends no hook.

## Items: older versions

Each save that changes an item keeps the draft before it, the last 20 (ADR 0079). `listItemRevisions(deps, actor, type, id)`
lists them; `restoreItemRevision(deps, actor, type, id, revisionId, baseRevision?)` makes one the draft again. It needs
the type's `edit` permission and a person, never the AI, and it leaves the live copy as it is. The schema screens
do both ("Older versions" under an item). A version your schema refuses today cannot come back, so let new fields be optional.

Your `serverFields` never come back with a version: the values of now stay, and `serverFieldsOnSave` runs as for any
save. So a sign-off that ends with new words ends here too.

## Schema screens

`ctx.screens.add({ name, label, type, fields: screenFields(MyFields) })` gives one of your content
types a list and an edit form in the admin panel, at `/apps/<id>/<name>`, with no admin code.
`screenFields` reads the Zod object: strings become text inputs (longer than 200 characters a text
box), numbers number inputs, booleans checkboxes, string enums a choice, and a `PhotoIdSchema` (from
`@pagewell/schemas`) a photo: the person picks one from the media library or uploads one, and the
media id is saved (ADR 0086); a list of text, numbers or choices a `list`
(a text box with one entry per line, or a tick per choice) and an object of them a `group` (a box
of its own inputs, left out while all are empty). Lists of objects and objects in objects are
refused. The form follows the schema's input side, so a transform still gets an input. Labels come from
`.meta({ title })`, `.describe()` or the `labels` argument. Core serves the routes under
`/screens/<name>/items` with the type's permissions; publishing stays people-only (ADR 0036).
The form saves and makes live only the version the person has open (ADR 0072).

## Your own page in the admin

When the ready form is not enough, draw the page yourself (ADR 0102). The menu and the frame stay the admin's:

```ts
ctx.admin.page({
  name: "orders", // at /apps/<id>/orders; the name of one of your screens or inboxes takes its place
  label: "Orders",
  icon: "tag", // a name from the admin's icon list; an unknown one shows a list icon
  group: "content", // or "site"
  script: "orders.js", // in the site's assets/app-pages/<id>/, with the modules it imports
  style: "orders.css", // optional
  phone: true, // optional: a tab in the phone's bar (two at most)
  create: "New order", // optional: the phone's + button, opens /apps/<id>/orders/new
});
```

```ts
import type { OpenAdminPage } from "@pagewell/plugin-sdk";

export const open: OpenAdminPage<HTMLElement> = (host, call) => {
  let typed = false;
  host.append(call.item === null ? drawList() : drawForm(call.item, () => (typed = true)));
  return { unsaved: () => typed, close: () => stopTimers() };
};
```

- `call.item` is what follows the name in the address: an id, `new`, or null for the page itself. `open` runs again for each one.
- A plain link below `call.admin`, or `call.go("/media")`, opens another screen without a reload. `call.keep("7")` puts the id of a new
  item in the address after its first save, and the page stays open.
- A page with the name of a form inbox takes its line in the menu, and only people with the inbox's permission see it. Read the
  entries through the inbox routes (`/api/admin/plugins/<id>/inbox/<form>/entries`); they keep their rights and never answer the AI.
- Read and save through `/api/admin/…` with the person's session: your screens' routes, `ctx.routes.admin`, the core's own. The server
  checks every right, so the page only decides what it shows.
- Plain headings, buttons, inputs and links already look like the admin's. For the rest use its CSS variables, which follow the dark
  mode: `--bg`, `--surface`, `--soft`, `--hover`, `--fg`, `--muted`, `--border`, `--border-strong`, `--primary`, `--primary-fg`,
  `--primary-soft`, `--primary-soft-fg`, `--success-soft`, `--warning-soft`, `--danger-soft` (each with `-fg`), `--radius-md`,
  `--radius-xl`, `--shadow-sm`. Put your own rules below a class of your page: they share the document with the admin.

### A number on "Your site"

When something waits for a person in your app, say so on the admin's first screen (ADR 0105):

```ts
ctx.admin.counter({
  name: "new-orders",
  one: "new order",
  many: "new orders",
  page: "orders", // one of your own admin pages: a press opens it
  permission: "shop:read_orders", // only these people see it
  count: async ({ db }) =>
    (await db.all<{ n: number }>(sql`SELECT count(*) AS n FROM shop_orders WHERE state = 'new'`))[0]?.n ?? 0,
});
```

At most 3 for each plugin, one quick query each. Nothing shows at 0, while the plugin is off, or when the count fails or takes over
2 seconds. Give a number only, never a name or a text.

## Fields on posts

`ctx.postFields.add({ label, description, schema, fields: screenFields(schema) })` (once per plugin)
adds typed fields to every core post, for example a corrections note. Core keeps one row per post
and plugin, checks every save with `schema`, and serves `GET /api/admin/posts/<id>/plugin-fields` and
`PUT …/plugin-fields/<id>`: people only, with the post's own rights (a live post needs publish rights),
while the plugin is on. A save is a change of the post: its `updatedAt` moves, so an approval of the version
before is refused, and the admin form saves only over the version the person opened (`?baseRevision=`, ADR 0072).
The admin panel draws the form at `/posts/<id>/fields` (linked from Approvals).
The AI reads them in `get_post` as `pluginFields` with your `label` and one-line `description`, and
cannot change them (ADR 0052).

On a live post page (published, not trashed; never a draft or a guest preview) your fields reach your
structured-data maker as `fields` and the theme as `post.fields.<plugin id>` (a dash in the id becomes
`_`), e.g. `{{#post.fields.my_news.note}}<p class="note">{{post.fields.my_news.note}}</p>{{/post.fields.my_news.note}}`
in a theme's `post.html` (ADR 0056). They are parsed again by your schema first; like a content item's
view, no field ending in `Html` is printed raw and unsafe links are dropped. Fields saved on a live post
show at once: only people with publish rights may save them there.

Add `perLocale: true` for a text that follows the post's language (a corrections note per translation).
Core then stores `{ <locale>: value }`, checks each value with your `schema`, and the admin form shows one
part per translation. A live page and your structured-data maker get the page's language only; a
language without a value gets none, never another language's. The AI sees `perLocale: true` in
`get_post` (ADR 0059).

## Words in the page's language

`ctx.words.add({ heading: { <every locale>: "..." }, ... })` (once per plugin, 1 to 50 keys, each a
plain name that is not `url`, `href`, `src` or `srcset`, each text 1 to 200 characters in every language Pagewell supports) gives a theme short texts
that follow the page's language, with no rule that names a language. While the plugin is on, a theme
reads them as `appWords.<plugin id>.<key>` (a dash in the id becomes `_`), e.g.
`<h2>{{appWords.my_news.correction}}</h2>`. They are plain text, never printed raw; the AI sees them in
`get_site_data` (ADR 0059).

## Sandbox samples

`ctx.samples.add(type, items)` ships example items of one of your content types: each item has a
`slug` and `data` in every locale Pagewell supports. When the owner tries the sandbox while your
plugin is on, they load published with the sample site and leave with it (ADR 0037).

Items that point at each other use a placeholder id (ADR 0064): the item gets `ref: sampleItemRef(1)`,
and `sampleItemRef(1)` stands wherever other sample items, or blocks of your sample pages, hold its
id. The sandbox swaps it for the real one. A ref works only inside its own plugin. An item of every language (`itemLocale: "main"`) loads once,
with its main-language data.

```ts
ctx.samples.add(artist, [{ ref: sampleItemRef(1), en: ada, fa: adaFa, de: adaDe }]);
const bowl = { slug: "bowl", data: { title: "Bowl", artistId: sampleItemRef(1) } };
ctx.samples.add(artwork, [{ en: bowl, fa: bowl, de: bowl }]);
```

`ctx.samples.photos([...])` (1 to 12) adds pictures (ADR 0066). Each has a `ref` from
`samplePhotoRef(n)`, a `file` name, the `width` and `height` of the largest file, and an `alt` text in
every locale. The ref stands wherever a sample item or a block holds a media id, and as the `cover` of a
sample post. The site ships the files as WebP: `assets/samples/<plugin id>/<file>.webp` (1600 px wide),
`<file>-960.webp` and `<file>-480.webp`. A photo without its files is left out and the sample still loads.

```ts
const alt = { en: "A blue bowl", fa: "یک کاسهٔ آبی", de: "Eine blaue Schale" };
ctx.samples.photos([{ ref: samplePhotoRef(1), file: "bowl", width: 1600, height: 1200, alt }]);
```

`ctx.samples.pages([...])` and `ctx.samples.posts([...])` ship core pages and posts for the sample
site, so a sandbox of your business shows your blocks (ADR 0054). Each has a `key` and, in every
locale, a `title` and `slug`; a page has `blocks` (core blocks and plugin blocks as `{ type, data }`),
a post a `summary`, a rich-text `body` and `daysAgo`. A page with `home: true` becomes the home page
(the first plugin in config order wins); `menu` (a label per locale) adds it to the main menu. At
start every block passes its check and no slug repeats one of a sample site
(`@pagewell/samples`) or of another plugin.

```ts
ctx.samples.pages([
  {
    key: "front",
    home: true,
    menu: { en: "Today", fa: "امروز", de: "Heute" },
    t: {
      en: { title: "Today", slug: "today", blocks: [{ type: "faq-list", data: { heading: "Questions" } }] },
      fa: { title: "امروز", slug: "emruz", blocks: [{ type: "faq-list", data: { heading: "پرسش‌ها" } }] },
      de: { title: "Heute", slug: "heute", blocks: [{ type: "faq-list", data: { heading: "Fragen" } }] },
    },
  },
]);
```

`ctx.samples.categories([...])` and `ctx.samples.tags([...])` (1 to 12 of each) add core categories and tags for these
posts (ADR 0099). A category has a `ref` from `sampleCategoryRef(n)`, which stands as the `category` of a sample post
and wherever a block of a sample page holds a category id; a tag has a `key`, named in the `tags` of a post.

```ts
const city = { ref: sampleCategoryRef(1), icon: "city", t: { en: { name: "City", slug: "city" }, fa, de } };
ctx.samples.categories([city]);
ctx.samples.tags([{ key: "council", t: { en: { name: "Council", slug: "council" }, fa, de } }]);
ctx.samples.posts([{ key: "bridge", category: sampleCategoryRef(1), tags: ["council"], daysAgo: 1, t }]);
```

## Page-head tags

`ctx.head.add({ scriptHosts, connectHosts, scripts, tags(settings) })` adds tags to the <head> of live pages
while your plugin is on, e.g. a counter script. Only three kinds exist: a script file (with
`async`, `defer` and `data-*` attributes), a named `meta` and a `preconnect` link. Scripts load only
from your declared `https:` hosts, which the page CSP allows, or are your own (below). `tags` gets your parsed settings and runs for
every page, so keep it pure (ADR 0038). `testPlugin(...).headTags()` shows what pages get.

Inline code is never allowed. For code of your own, for example a question to the visitor before another
script loads, add `scripts: { ask: "<JavaScript code>" }` (1 to 5 files) and a script tag with
`src: pluginScriptPath("<plugin id>", "ask")`. The site serves the file itself, so no host has to be
declared (`scriptHosts: []`). The code is fixed and anyone can read it, also while the plugin is off:
pass settings in `data-*` attributes and check them again in the script (ADR 0081).
[`plugin-analytics`](../../plugins/analytics/README.md) does all of this in a small example.

## Settings

Give the definition `settings: MySettings`, a Zod object whose every field has a default (`{}` must
parse; the start fails otherwise), and `settingsFields: screenFields(MySettings)` for the form. Core
keeps the values in the site settings and serves `GET` and `PUT /api/admin/plugins/<id>/settings`:
owners and admins only (`settings:manage`), checked by your schema, audited, a 404 while the plugin
is off. The admin panel draws the form at `/apps/<id>/settings`; fields you leave out of the form
keep their value. Read them typed with `readPluginSettings(deps, "<id>", MySettings)` in admin routes,
tools, jobs and hooks, and with `settings(MySettings)` in a public route's call (return only what
visitors may see). The AI has no tool to read or change them (ADR 0039).

**Never a secret.** Settings are plain data any owner or admin reads and the backup copies: no API
key, password or token that grants access. Plugin code gets no server secret either (`PluginDeps`).

## Exports

| Export                                                                  | What it does                                             |
| ----------------------------------------------------------------------- | -------------------------------------------------------- |
| `definePlugin` and contract types                                       | The plugin definition and what `setup(ctx)` may register |
| `saveItemDraft`, `publishItem`, `unpublishItem`, `getItem`, `listItems` | Items of the plugin's content types in the core store    |
| `getItems`                                                              | Up to 90 items by id in one query (ADR 0088)             |
| `trashItem`, `restoreItem`, `deleteItemForever`, `listTrashedItems`     | Their trash, for people with the `publish` permission    |
| `listItemRevisions`, `restoreItemRevision`                              | The older versions of an item                            |
| `listFormEntries`                                                       | The newest entries of a visitor form                     |
| `itemGuestLinks`                                                        | An item's open guest links and the guests' answers       |
| `createPostDraft`                                                       | A core post draft from the plugin's data (never live)    |
| `screenFields`                                                          | The form fields of a schema screen, from a Zod object    |
| `readPluginSettings`                                                    | The plugin's settings, parsed by its schema              |
| `CORE_VERSION`                                                          | The plugin API version `requires` is checked against     |

## Exports (`./testing`)

Needs Node (an in-memory `node:sqlite` database). `testPlugin(definition)` installs the plugin with
the real start checks, migrates core and the plugin, and returns helpers that go through the same
guards as the server: `turnOn()`, `admin(method, path, { actor, body })`, `visit(path, query)`,
`tool(name, input, actor)`, `job(name)`, `send(form, body, ip)`. `personAs(role)` and `aiAs(role)` make actors.

## Rules a plugin follows

- Import only `@pagewell/core`, `@pagewell/schemas` and this package; never another plugin.
- Names are namespaced: permissions `<prefix>:<action>`, tables `<prefix>_*`, tools
  `<prefix>_<name>`, content types `<id>:<name>`, guides `<id>-*` (prefix = id with `-` as `_`).
- MCP tools use an AI-safe permission (drafts only). A content type's `publish` permission is
  never AI-safe. Handlers answer JSON; visitors' routes read published items only.
- **The AI must know every feature.** Pagewell is MCP-first: each thing a plugin adds must be
  visible to the AI. Blocks give `description` and `sample` (ADR 0044); content types, settings
  and forms give labels the AI reads; anything else the owner's AI should use gets an MCP tool or a
  guide (`<id>-*`). When you add or change a feature, update these in the same change.
- `setup` only registers. A new plugin is off until an owner turns it on.
