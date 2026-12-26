import type { PluginFormView } from "@pagewell/render";
import type {
  CategoryColor,
  CategoryIcon,
  HeadTag,
  Locale,
  Permission,
  PluginAbout,
  PluginAdminPage,
  PluginManifest,
  PluginPostDraft,
  PluginScreenField,
  PublishedItem,
  RichTextDoc,
  Theme,
} from "@pagewell/schemas";
import type { Actor } from "../actor.js";
import type { Migration } from "../db/migrate.js";
import type { SecretFreeConfig, SecretFreeDeps } from "../deps.js";
import type { HookEvents } from "../hooks.js";
import type { ItemFilter, ItemOrder, ItemReader, ItemRule } from "../modules/items/items.public.js";
import type { BlockLoadCall } from "../modules/live/block-data.js";
import type { PluginPermission } from "../permissions/permissions.js";
import type { PublicDeps } from "../public/public-deps.js";
import type { FieldName, ItemRules } from "./item-rules.js";
import type { PluginPostFieldsDef } from "./post-fields.js";
import type { PluginWords } from "./words.js";

export type { ItemPublishCall } from "./item-rules.js";

// The plugin contract, version 2 (ADR 0029). Types and `definePlugin` only; the registry enforces the rules.

/** One parse problem: where, and why (never the value). */
export type ParseIssue = { path: readonly PropertyKey[]; message: string };

/** Anything with Zod's `safeParse`; the handler gets the parsed value. */
export type Parser<T = unknown> = {
  safeParse(
    value: unknown,
  ): { success: true; data: T } | { success: false; error?: { issues: readonly ParseIssue[] } };
};

/** The settings plugin code may read: never the server secret or anything else secret. */
export type PluginConfig = SecretFreeConfig;

/** What plugin handlers and hooks get: the request's services, with `config` cut to `PluginConfig`. */
export type PluginDeps = SecretFreeDeps;

/** JSON the server sends back as is. Plugins never answer HTML: visitors see what themes draw. */
export type JsonAnswer = unknown;

/** Served at `/api/admin/plugins/<id><path>` after the session, the origin check and `permission`. */
export type PluginAdminRoute<I = unknown> = {
  method: "GET" | "POST" | "PUT" | "DELETE";
  /** `/entries` or `/entries/:id`: plain segments and `:params` only. */
  path: string;
  permission: Permission;
  /** Schema of the JSON body (not for GET). A body that does not parse is a 400 before the handler. */
  input?: Parser<I>;
  handler(call: {
    input: I;
    params: Record<string, string>;
    deps: PluginDeps;
    actor: Actor;
  }): Promise<JsonAnswer>;
};

/**
 * A read for visitors at `/api/public/plugins/<id><path>` (GET only). It gets the published-only
 * reader, never the database: public answers come from published rows only (ADR 0008).
 * `null` is a 404.
 */
export type PluginPublicRoute = {
  path: string;
  handler(call: {
    params: Record<string, string>;
    query: URLSearchParams;
    read: ItemReader;
    /** The plugin's settings parsed by `schema` (the defaults when unset). Return only what visitors may see. */
    settings<T>(schema: Parser<T>): T;
    deps: Pick<PublicDeps, "clock" | "log"> & { config: PluginConfig };
  }): Promise<JsonAnswer | null>;
};

/** An MCP tool, named `<prefix>_<name>` for clients. `permission` must be AI-safe (drafts only, ADR 0007). */
export type PluginMcpTool<I = unknown> = {
  /** `[a-z][a-z0-9_]*`. */
  name: string;
  description: string;
  /** Only reads: AI apps may call it without asking the person each time. */
  readOnly?: boolean;
  input: Parser<I>;
  permission: Permission;
  handler(input: I, call: { deps: PluginDeps; actor: Actor }): Promise<unknown>;
};

/** What an item page's `view` gets: the published item, the page's language and read-only helpers. */
export type ItemViewCall<T> = {
  item: PublishedItem & { data: T };
  /** The language of the page (with `itemLocale: "main"` the item itself is saved in the main one). */
  locale: Locale;
  /** Published items only, at most `ITEM_VIEW_READS` calls per page (each call is one query). */
  read: ItemReader;
  /** The plugin's settings parsed by `schema` (the defaults when unset). */
  settings<S>(schema: Parser<S>): S;
};

/** What a page's `filter` gets: the plugin's settings parsed by `schema` (the defaults when unset). */
export type ItemFilterCall = { settings<S>(schema: Parser<S>): S };

/** What a list's `find` gets. `read` finds published items only, at most `ITEM_LIST_READS` calls for the whole page. */
export type ItemFindCall = ItemFilterCall & {
  /** The language of the page, and the one its items are saved in. */
  locale: Locale;
  itemLocale: Locale;
  read: ItemReader;
  /** The page's own `filter`, for numbers that agree with the list. */
  filter?: ItemFilter;
};
/** What a visitor chose, once the plugin accepted it. */
export type ItemListChoice = {
  /** The accepted part of what was asked: it stays in the links to other pages and languages. */
  chosen: Readonly<Record<string, string>>;
  /** All must match, together with the page's own `filter`. */
  where?: readonly ItemRule[];
  order?: ItemOrder;
};
/**
 * A list that visitors narrow and sort by its address: `/en/books/?shelf=sea&sort=title` (ADR 0106). Such a page is drawn for each
 * request, is never stored and is `noindex`; it works without script.
 */
export type ItemListFind = {
  /** The names an address may carry, at most 12: `[a-z][a-z0-9_-]*`. All others are ignored. */
  params: readonly string[];
  /** Checks what was `asked` (raw text of a visitor, declared names only). Leave out what is not valid; `null`: the plain list. */
  choose(
    call: ItemFindCall & { asked: Readonly<Record<string, string>> },
  ): ItemListChoice | null | Promise<ItemListChoice | null>;
  /** More for the template as `find`, e.g. the filters with their numbers. Runs for the plain list too. */
  more?(call: ItemFindCall & { chosen: Readonly<Record<string, string>> }): Promise<Record<string, unknown>>;
};

/** What a page's `closedForSearch` gets. `settings` is the plugin's, parsed by `schema`. */
export type ItemSearchCall = ItemFilterCall & {
  db: PluginDeps["db"];
  /** The language of the pages asked about, and every language of the site. */
  locale: Locale;
  locales: readonly Locale[];
  /** Only this item matters (its page is being drawn). Missing: every published item (the sitemap). */
  slug?: string;
};

/**
 * What a visitor sees of one item. `data` goes to the template as `item` after the theme rules: every
 * text is escaped, a field ending in `Html` is dropped, a rich-text field `x` becomes `xHtml` (the core
 * rich-text renderer), an object with a `mediaId` gets its `photo` (with `srcset`) and one with a
 * `playerLink` its click-to-load player as `playerHtml`.
 */
export type ItemView = {
  /** The page's `<title>` and Open Graph title (at most 70 characters shows whole in results). */
  title: string;
  /** What search results and link cards show (at most 160 characters). `checkSeo` asks for one. */
  description?: string;
  /** Media id of the Open Graph image. */
  image?: string;
  data: Record<string, unknown>;
  /** One of the plugin's visitor forms on the page, drawn by core as `item.formHtml` (ADR 0087). */
  form?: PluginFormView;
};

/**
 * Public pages for a content type (ADR 0042): `/<locale>/<base>/<slug>/` for each published item,
 * and with `list`, `/<locale>/<base>/` (page n at `/<locale>/<base>/<n>/`). Only published items,
 * only while the plugin is on. The theme draws `item-<base>.html` (and `items-<base>.html`) inside
 * its layout: its own file of that name if it has one, else the plugin's `template`.
 */
export type PluginItemPage<T> = {
  /** `[a-z][a-z0-9-]*`, unique among plugins, not a core address word (`category`, `search`, …). */
  base: string;
  /**
   * `page` (default): the item is saved in the page's language. `main`: one item holds every
   * language and is saved in the site's main language; `view` picks the words for `locale`.
   */
  itemLocale?: "page" | "main";
  /** Only what visitors may see; `null` is a 404. May read other published items (`read`). */
  view(call: ItemViewCall<T>): ItemView | null | Promise<ItemView | null>;
  /** A theme template (the theme engine's syntax), drawn with `item` and the site data. */
  template: string;
  /** CSS for the templates: logical properties only. */
  css?: string;
  /** The list page: `items` (each with its `url`), `total` and `pager` (`{{>pw.pager}}`). */
  list?: {
    /** The page's title in the page's language. */
    title(locale: Locale): string;
    /** One item as a list shows it: pure and quick, no reads. Fields as for `view`; `call.settings` as there. */
    card(item: PublishedItem & { data: T }, locale: Locale, call: ItemFilterCall): Record<string, unknown>;
    template: string;
    /** Items per page, 1 to 50. Default 12. */
    perPage?: number;
    /** Filters and orders a visitor chooses. */
    find?: ItemListFind;
  };
  /**
   * Which published items have pages, from the plugin's settings (e.g. no page for sold works while a
   * setting says so). The rule runs in the query of the item page, the list (its count and pager) and
   * the sitemap, so they always agree. `null` or no function: every published item.
   */
  filter?(call: ItemFilterCall): ItemFilter | null;
  /**
   * The slugs of published items whose page in `locale` is not ready for search engines (e.g. its own
   * text is missing). Visitors still see the page; core marks it `noindex` and leaves it out of the
   * sitemap (ADR 0103). One quick query on published rows, for `slug` alone when it is given.
   */
  closedForSearch?(call: ItemSearchCall): Promise<readonly string[]>;
  /**
   * schema.org data for the item's live page, e.g. `{ "@type": "VisualArtwork", artMedium: … }`. Goes
   * on the page's `Article` node: your `@type` and extra properties, core's title, address and date
   * win. Never on a guest preview. Return only what the page shows.
   */
  structuredData?(call: ItemStructuredDataCall<T>): Record<string, unknown> | null;
  /**
   * The items are in the sitemap (default). To leave them out, say why in `{ off: "…" }` (10 to 200
   * characters, e.g. pages that only repeat another page). `false` is refused at start (ADR 0058).
   */
  sitemap?: true | { off: string };
  /** The words site search finds the item by in `locale`, made when it is published. No function: not found. */
  search?(data: T, locale: Locale): { title: string; text: string } | null;
  /**
   * The item in the published-items feed (`/api/public/feed`, ADR 0062) in `locale`. No function: the
   * type is not in the feed. Pure and quick, no reads. Return only what the item's page shows; `null`
   * leaves the item out.
   */
  feed?(data: T, locale: Locale): ItemFeedEntry | null;
};

/** One item as the feed shows it: words of its page and the media id of its main photo. */
export type ItemFeedEntry = { title: string; summary?: string; image?: string };

/**
 * A schema.org node for a live page (`StructuredDataSchema`): `@type` and plain properties, at most
 * three levels, addresses absolute http(s). `null`: none. Pure and quick: runs for every page drawn.
 * A node that throws or does not fit is dropped and logged.
 */
export type StructuredDataMaker<C> = (call: C) => Record<string, unknown> | null;

/** What `page.structuredData` gets: the published item, what its page shows, and absolute addresses. */
export type ItemStructuredDataCall<T> = {
  item: PublishedItem & { data: T };
  locale: Locale;
  view: ItemView;
  /** The page's absolute address. */
  url: string;
  /** The absolute address of the view's `image`, when it has one. */
  imageUrl?: string;
  settings<S>(schema: Parser<S>): S;
};

/** What a post maker gets: the facts the live post page shows, in the page's language. */
export type PostStructuredDataCall = {
  post: {
    id: string;
    title: string;
    summary: string | null;
    publishedAt: string;
    authorName: string | null;
    /** The category's address word, if the post has one. */
    categorySlug: string | null;
    tags: readonly string[];
  };
  locale: Locale;
  url: string;
  imageUrl?: string;
  /** This plugin's own fields of the live post (`postFields.add`, ADR 0056), or null when it has none. */
  fields: Readonly<Record<string, unknown>> | null;
  settings<S>(schema: Parser<S>): S;
};

/** A content type kept in the core item store: one draft → publish workflow for every type. */
export type PluginContentTypeDef<T> = ItemRules<T, FieldName<T>> & {
  /** `[a-z][a-z0-9-]*`; the type id is `<plugin id>:<name>`. */
  name: string;
  label: string;
  /** Schema of an item's data, checked on every draft save. */
  fields: Parser<T>;
  /** Who may read and edit drafts. May be AI-safe. */
  edit: Permission;
  /** Who may publish and unpublish. Never AI-safe: a person makes things live. */
  publish: Permission;
  /** Public pages for its published items (ADR 0042). */
  page?: PluginItemPage<T>;
};

/** What `contentTypes.register` returns: pass it to the item services and the reader. */
export type ContentType<T = unknown> = Readonly<ItemRules<T>> & {
  readonly id: string;
  readonly label: string;
  readonly fields: Parser<T>;
  readonly edit: Permission;
  readonly publish: Permission;
  readonly page?: PluginItemPage<T>;
};

/**
 * A page block (a section kind) the page designer and the AI can add, as `<plugin id>-<name>`.
 * Its data is checked by `fields` on every page save. The theme draws it with its own
 * `section-<kind>.html` if it has one, else with `template`. While the plugin is off, it shows nothing.
 */
export type PluginBlock<T = unknown> = {
  /** `[a-z][a-z0-9-]*`; the block type is `<plugin id>-<name>`. */
  name: string;
  label: string;
  /** One plain sentence for the AI's design tools: what the section shows. At most 200 characters. */
  description: string;
  fields: Parser<T>;
  /** One valid `data` object, shown to the AI as an example. A sample `fields` refuses is a start error. */
  sample: T;
  /** A theme template (the theme engine's syntax), drawn with the section's fields. */
  template: string;
  /** CSS for the template: logical properties only (`margin-inline-start`, `text-align: start`). */
  css?: string;
  /**
   * Reads published content when a page with the section is drawn (ADR 0047), e.g. the newest posts of
   * the section's category. Its result joins the section's fields with the rules of an item view (text
   * escaped, links checked, a `mediaId` gets its `photo`). All loaders of a page share
   * `BLOCK_LOAD_READS` reads; a loader that fails or reads too much leaves the section its own fields.
   */
  load?: {
    /** One line for the AI's design tools: the fields the loader adds, e.g. "posts: newest posts (title, url, date, photo)". */
    adds: string;
    run(call: BlockLoadCall<T>): Promise<Record<string, unknown>>;
  };
  /**
   * One of the plugin's visitor forms in the section, drawn by core as `formHtml` (ADR 0093): the template
   * prints `{{formHtml}}`. `null`, or a form its settings closed: no form. Core leaves out a field whose
   * `fieldsEnabledBy` setting is off.
   */
  form?(call: BlockFormCall<T>): PluginFormView | null;
};

/** What a block's `form` gets: the section's own data, the page's language and the plugin's settings. */
export type BlockFormCall<T> = Omit<BlockLoadCall<T>, "read">;

/** A whole theme a plugin ships (`themes.add`). */
export type PluginTheme = { readonly id: string; readonly theme: Theme; readonly description?: string };

/**
 * Background work the jobs runner calls while the plugin is on, e.g. removing old rows from the
 * plugin's own tables. `run`: on every runner call (every few minutes; keep it to a query or two);
 * `week`: once a week, after the core weekly jobs. A failing job is logged and never stops another.
 */
export type PluginJob = {
  /** `[a-z][a-z0-9-]*`; the runner reports it as `<plugin id>: <name>`. */
  name: string;
  every: "run" | "week";
  run(deps: PluginDeps): Promise<unknown>;
};

/**
 * A visitor form at `POST /api/public/plugins/<id>/forms/<name>`, with the core form guards: the
 * body size cap, this site's Origin only, a solved captcha, a hidden trap field and an hourly limit
 * per sender. Core stores each submission in the plugin's `table`; the plugin reads it in admin routes.
 */
export type PluginPublicForm<I> = {
  /** `[a-z][a-z0-9-]*`. */
  name: string;
  /** Schema of the visitor's `fields`. Reject HTML: store and show plain text only (ADR 0009). */
  fields: Parser<I>;
  /** Largest body in bytes, at most `PLUGIN_FORM_MAX_BYTES`. Default 4 KiB. */
  maxBytes?: number;
  /**
   * A `<prefix>_*` table one of the plugin's migrations creates, with at least `id TEXT PRIMARY KEY`,
   * `data TEXT NOT NULL` (the parsed fields as JSON), `ip_hash TEXT NOT NULL` and
   * `created_at TEXT NOT NULL`, and an index on `(ip_hash, created_at)` for the hourly limit.
   */
  table: string;
  /**
   * A boolean field of the plugin's `settings` that opens the form. While it is false the form answers
   * like a path that does not exist (404) and stores nothing. Without it the form is open while the plugin is on.
   */
  enabledBy?: string;
  /**
   * Optional fields that follow a boolean field of the plugin's `settings`, e.g. `{ email: "askEmail" }`.
   * While it is false an entry with that field is refused and nothing is stored (ADR 0089).
   */
  fieldsEnabledBy?: { readonly [K in keyof I as undefined extends I[K] ? K : never]?: string };
  /** Entries one sender may leave per hour, 1 to `FORM_LIMIT_PER_HOUR` (the default). */
  perHour?: number;
  /** Photos a visitor may send with an entry (ADR 0051). The table then has a `photos TEXT` column. */
  photos?: PluginFormPhotos;
  /** An admin inbox for the entries, with a status per entry (ADR 0050). */
  inbox?: PluginFormInbox<I>;
};

/**
 * Visitor photos with a form entry (ADR 0051): sent as `multipart/form-data` (`payload` = the JSON
 * body, `photo` = each file). Core keeps JPEG, PNG and WebP only (by their bytes), removes hidden
 * photo data (location, camera), and stores them in the plugin's own storage prefix, never in the
 * media library: they are not public, and a purge of old entries removes them too.
 */
export type PluginFormPhotos = {
  /** Photos per entry, 1 to `FORM_PHOTOS_MAX` (3). */
  max: number;
  /** Largest photo in bytes, 64 KiB to `FORM_PHOTO_MAX_BYTES` (5 MiB). Default 2 MiB. */
  maxBytes?: number;
  /** Who may see the photos in the admin (people only, never the AI). */
  permission: Permission;
};

/**
 * The admin inbox of a form (ADR 0050): core serves the list, an entry and its status under
 * `/inbox/<form>/entries`, and the admin panel draws them at `/apps/<id>/inbox/<form>`. The table has
 * a `status TEXT` column (and `post_id TEXT` with `post`). Entries are visitors' words: people only.
 */
export type PluginFormInbox<I> = {
  /** The menu entry, e.g. "Reader tips". */
  label: string;
  /** Who may read the entries and change their status. */
  permission: Permission;
  /** 2 to 8 statuses, `[a-z][a-z0-9-]*`; a new entry gets the first. */
  statuses: readonly string[];
  /** How an entry shows, from `screenFields(fields)`; the first text field is its title in the list. */
  fields: readonly PluginScreenField[];
  /**
   * "Make a post draft": core saves `draft(data)` with `createPostDraft` (the person needs
   * `posts:create`), keeps the post id and sets `status`. An entry makes one post at most.
   */
  post?: { status: string; draft(data: I): PluginPostDraft };
};

/** What `forms.public` returns: pass it to `listFormEntries` to read the form's entries. */
export type FormStore<I = unknown> = {
  readonly name: string;
  readonly table: string;
  readonly fields: Parser<I>;
  /**
   * Whether visitors can send the form, given the plugin's parsed settings (what `call.settings(schema)`
   * returns): a block or page hides the form when this is false.
   */
  isOpen(settings: unknown): boolean;
  /** With photos: entries keep the names of their photos (`listFormEntries` gives them as `photos`), kept in `folder`. */
  readonly photos?: { readonly max: number; readonly folder: string };
  /**
   * With an inbox: the statuses (the first is a new entry's), whether entries keep a post id, and
   * whether they keep the time of their last status change (a `status_at TEXT` column, ADR 0065).
   */
  readonly inbox?: {
    readonly statuses: readonly string[];
    readonly post: boolean;
    readonly statusAt: boolean;
  };
};

/**
 * An admin screen for one of the plugin's content types (`screens.add`): a list and an edit form the
 * admin panel draws from `fields`. `@pagewell/plugin-sdk` makes the fields from a Zod object (`screenFields`).
 */
export type PluginScreenDef = {
  /** `[a-z][a-z0-9-]*`; the admin path is `/apps/<plugin id>/<name>`. */
  name: string;
  /** The menu entry. */
  label: string;
  type: ContentType;
  fields: readonly PluginScreenField[];
};

/** One sample item for the sandbox: its address and data in every locale Pagewell supports. */
export type PluginSampleItem<T = unknown> = Record<Locale, { slug: string; data: T }> & {
  /** From `sampleItemRef`: other sample items and sample pages name this item by it (ADR 0064). */
  ref?: string;
};

/**
 * A picture for the sandbox (`samples.photos`, ADR 0066). The site ships its files, WebP in three widths:
 * `samples/<plugin id>/<file>.webp` (1600 px), `-960` and `-480`. They load into the media library.
 */
export type PluginSamplePhoto = {
  /** From `samplePhotoRef`: sample items, page blocks and post covers name the photo by it. */
  ref: string;
  /** The file name without folder, size and `.webp`. */
  file: string;
  /** Size in pixels of the largest file. */
  width: number;
  height: number;
  alt: Record<Locale, string>;
};

/** One block of a sample page: a core block or a plugin block (`<plugin id>-<name>`) with its data. */
export type PluginSampleBlock = { type: string; data: Record<string, unknown> };

/**
 * A core page for the sandbox (`samples.pages`), in every locale Pagewell supports, so a sample site
 * of the business shows the plugin's blocks. Loaded, published, while the plugin is on.
 */
export type PluginSamplePage = {
  /** Unique among the plugin's sample pages and posts. */
  key: string;
  /** This page becomes the sample's home page (the first plugin in config order that asks wins). */
  home?: true;
  /** A link to the page in the sample's main menu, labelled in every locale. */
  menu?: Record<Locale, string>;
  t: Record<Locale, { title: string; slug: string; blocks: readonly PluginSampleBlock[] }>;
};

/** A core category for the sandbox (`samples.categories`, ADR 0099). */
export type PluginSampleCategory = {
  /** From `sampleCategoryRef`: sample posts and page blocks name the category by it. */
  ref: string;
  icon?: CategoryIcon;
  color?: CategoryColor;
  t: Record<Locale, { name: string; slug: string; description?: string }>;
};

/** A core tag for the sandbox (`samples.tags`, ADR 0099); sample posts name it by its key. */
export type PluginSampleTag = { key: string; t: Record<Locale, { name: string; slug: string }> };

/** A core post for the sandbox (`samples.posts`), in every locale; published `daysAgo` days before the load. */
export type PluginSamplePost = {
  key: string;
  daysAgo: number;
  /** A sample photo of the plugin, by its `samplePhotoRef`. */
  cover?: string;
  /** A sample category of the plugin, by its `sampleCategoryRef`. */
  category?: string;
  /** Keys of the plugin's sample tags. */
  tags?: readonly string[];
  t: Record<Locale, { title: string; slug: string; summary: string; body: RichTextDoc }>;
};

/**
 * Tags for the <head> of live pages (`head.add`, ADR 0038), e.g. an analytics counter: only a
 * script file, a named meta tag or a preconnect hint, each checked on every page. Scripts load only
 * from `scriptHosts`, which the page CSP allows for every installed plugin, or are the plugin's own.
 */
export type PluginHeadDef = {
  /** Hosts its script files come from (`static.example.com`): no scheme, no wildcard. May be empty with `scripts`. */
  scriptHosts: readonly string[];
  /** Hosts its scripts send to (CSP `connect-src`). */
  connectHosts?: readonly string[];
  /**
   * The plugin's own script files, name to JavaScript code, served by the site (ADR 0081). A tag loads one
   * with `src: pluginScriptPath(<plugin id>, <name>)`. Fixed code that anyone can read: a setting
   * reaches it only through the tag's `data-*` attributes, which the script must check.
   */
  scripts?: Readonly<Record<string, string>>;
  /**
   * The tags for this site, from the plugin's settings (parsed by its `settings` schema; its defaults
   * when unset or invalid). Runs for every page drawn: pure and quick, no I/O.
   */
  tags(settings: unknown): readonly HeadTag[];
};

/** "3 new messages" on the admin's first screen, "Your site" (ADR 0105). Nothing shows while the number is 0. */
export type PluginAdminCounter = {
  name: string;
  /** The words after the number, for 1 and for more: "new message", "new messages". */
  one: string;
  many: string;
  /** The name of the plugin's own admin page it opens. */
  page: string;
  /** Who sees it. */
  permission: Permission;
  /** One quick query: a number, never what it counts. */
  count(deps: PluginDeps): number | Promise<number>;
};

/** A text the AI can read with `get_guide`. The id starts with `<plugin id>-`. */
export type PluginGuide = { id: string; title: string; when: string; text: string };

export type PluginHookHandler<P> = (payload: P, deps: PluginDeps) => void | Promise<void>;

/**
 * What `setup` may register. Collected once at start; nothing here runs per request.
 * Rule: Pagewell is MCP-first, so everything a plugin adds must be visible to the AI (block
 * `description` and `sample`, labels, MCP tools or guides). A new extension point here must also
 * show what it adds in the MCP tools or `@pagewell/knowledge` (ADR 0044).
 */
export type PluginContext = {
  hooks: {
    /** Runs on each request's bus, only while the plugin is on; a slow or failing handler never breaks a save. */
    on<K extends keyof HookEvents & string>(event: K, handler: PluginHookHandler<HookEvents[K]>): void;
  };
  routes: {
    admin<I>(route: PluginAdminRoute<I>): void;
    public(route: PluginPublicRoute): void;
  };
  contentTypes: { register<T>(def: PluginContentTypeDef<T>): ContentType<T> };
  forms: { public<I>(form: PluginPublicForm<I>): FormStore<I> };
  mcp: { tool<I>(tool: PluginMcpTool<I>): void };
  blocks: { add<T>(block: PluginBlock<T>): void };
  /**
   * A whole theme (templates and CSS, checked like any theme, logical CSS properties only). `name` is
   * `[a-z][a-z0-9-]*`. Core serves `POST /themes/<name>`: it puts the theme in the site preview.
   * `description`: one line (at most 200 characters) the AI's design tools show next to the theme.
   */
  themes: { add(def: { name: string; theme: Theme; description?: string }): PluginTheme };
  jobs: { add(job: PluginJob): void };
  guides: { add(guide: PluginGuide): void };
  screens: { add(screen: PluginScreenDef): void };
  head: { add(def: PluginHeadDef): void };
  /**
   * schema.org data for core posts' live pages (e.g. `NewsArticle`), once per plugin: your `@type` and
   * extra properties go on the post's `Article` node; core's facts win. The first plugin that is on
   * and gives a node is used.
   */
  structuredData: { posts(make: StructuredDataMaker<PostStructuredDataCall>): void };
  /**
   * Extra typed fields on core posts (e.g. a corrections note), once per plugin: stored per post,
   * checked by `schema`, drawn in the admin post form from `fields`, read by the AI with `get_post`.
   * Only people save them; only while the plugin is on.
   */
  postFields: { add(def: PluginPostFieldsDef): void };
  /**
   * Short texts for templates in every supported language, once per plugin (ADR 0059): a template
   * shows `{{appWords.<plugin id, - as _>.<key>}}` in the page's language.
   */
  words: { add(words: PluginWords): void };
  /**
   * Example items of one of the plugin's content types: the sandbox loads them, published, with the
   * sample site while the plugin is on, and removes them when the sandbox stops.
   */
  samples: {
    add<T>(type: ContentType<T>, items: readonly PluginSampleItem<T>[]): void;
    /** Pictures for the sample items, pages and posts; once per plugin. */
    photos(list: readonly PluginSamplePhoto[]): void;
    /** Core categories and tags for the sample posts; once per plugin each. */
    categories(list: readonly PluginSampleCategory[]): void;
    tags(list: readonly PluginSampleTag[]): void;
    /** Core pages for the sample site, with the plugin's blocks; once per plugin. */
    pages(list: readonly PluginSamplePage[]): void;
    /** Core posts for the sample site; once per plugin. */
    posts(list: readonly PluginSamplePost[]): void;
  };
  /** A page the plugin draws itself inside the admin's frame, at `/apps/<plugin id>/<name>` (ADR 0102). */
  admin: {
    page(page: PluginAdminPage): void;
    /** A number of what waits for a person, on the admin's first screen; at most 3 (ADR 0105). */
    counter(counter: PluginAdminCounter): void;
  };
};

export type PluginDefinition = PluginManifest & {
  /** The words on the Apps screen. */
  about: PluginAbout;
  /** New permissions and the built-in roles that get them. Resource = the plugin prefix. */
  permissions: readonly PluginPermission[];
  /**
   * Zod object schema of the plugin's own settings (`settings.pluginSettings.<id>`, ADR 0039). Every
   * field has a default, so `{}` parses. Owners and admins change them at `/settings`; the AI cannot.
   * Never a secret: an API key or password does not belong here (any admin reads them).
   */
  settings?: Parser;
  /** The admin panel's settings form, from `screenFields(schema)`. Fields not listed keep their value. */
  settingsFields?: readonly PluginScreenField[];
  /** The plugin's own tables, for private data. Every object name starts with `<prefix>_`. */
  migrations?: readonly Migration[];
  /** Called once at start, also for plugins that are off. Registers only, no I/O. */
  setup(ctx: PluginContext): void;
};

/** Gives a plugin file the contract's types. The checks run in `createPluginRegistry`. */
export const definePlugin = (definition: PluginDefinition): PluginDefinition => definition;
