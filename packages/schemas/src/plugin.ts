import { z } from "zod";
import { cappedRecord, IdSchema, type Locale, LocaleSchema, requiredText, SlugSchema } from "./common.js";
import { CursorSchema, PaginationQuerySchema } from "./pagination.js";

/** `trial` and `licensed` are for paid plugins. */
export const PluginStatusSchema = z.enum(["off", "on", "trial", "licensed"]);
export type PluginStatus = z.infer<typeof PluginStatusSchema>;

// Latin only (SlugSchema also allows other scripts), letter first, at most 31 characters: the id is also the
// block prefix (`id:block`) and, with `-` as `_`, the prefix of the plugin's tables and permissions.
export const PluginIdSchema = SlugSchema.max(31).regex(/^[a-z][a-z0-9-]*$/, "Invalid plugin id");

/** Plugin id → status. Lives only in settings (one write path for checks and audit). */
export const PluginStateSchema = cappedRecord(PluginIdSchema, PluginStatusSchema);
export type PluginState = z.infer<typeof PluginStateSchema>;

export const PluginPlanSchema = z.enum(["free", "paid"]);
export type PluginPlan = z.infer<typeof PluginPlanSchema>;

const VERSION = /^\d{1,5}\.\d{1,5}\.\d{1,5}$/;
const CARET_RANGE = /^\^\d{1,5}\.\d{1,5}\.\d{1,5}$/;

/** The data part of a plugin definition. `requires` is a caret range of the core version. */
export const PluginManifestSchema = z.object({
  id: PluginIdSchema,
  version: z.string().regex(VERSION, "Use x.y.z"),
  requires: z.string().regex(CARET_RANGE, "Use a caret range like ^1.2.0"),
  plan: PluginPlanSchema,
});
export type PluginManifest = z.infer<typeof PluginManifestSchema>;

const SCREEN_NAME = z.string().regex(/^[a-z][a-z0-9-]{0,30}$/, "Invalid screen name");
const pageFile = (type: "js" | "css") =>
  z.string().regex(new RegExp(`^[a-z][a-z0-9-]{0,40}\\.${type}$`), `Invalid ${type} file`);

/**
 * A page an app draws itself, inside the admin's frame at `/apps/<id>/<name>` (ADR 0102). `script` is a module of
 * the site's `assets/app-pages/<id>/` that exports `open` (`OpenAdminPage`); `style` is a stylesheet beside it. With
 * the name of a schema screen or a form inbox it takes that one's place. `phone`: a tab of the phone's bar. `create`: the label of
 * the phone's + button, which opens `/apps/<id>/<name>/new`.
 */
export const PluginAdminPageSchema = z.strictObject({
  name: SCREEN_NAME,
  label: requiredText(40),
  icon: z.string().max(30),
  group: z.enum(["content", "site"]),
  script: pageFile("js"),
  style: pageFile("css").optional(),
  phone: z.boolean().optional(),
  create: requiredText(40).optional(),
});
export type PluginAdminPage = z.infer<typeof PluginAdminPageSchema>;

/** One number of an app on "Your site" (ADR 0105): `text` is "3 new messages", `path` the page of the app it opens. */
export type WaitingCount = { path: string; icon: string; text: string };

/** What an app's page gets when it opens. */
export type AdminPageCall = {
  /** The page's name, and what follows it in the address: an id, `new`, or null for the page itself. */
  name: string;
  item: string | null;
  /** Where the admin starts (`/` or `/admin/`). A plain link to a screen below it keeps the frame. */
  admin: string;
  /** The website's address, without a slash at the end. */
  site: string;
  /** Opens a screen of the admin (`/apps/shop/orders`). */
  go(path: string): void;
  /** After the first save of a new item: the address gets its id, and this page stays open. */
  keep(item: string): void;
  /** The title of the browser's tab. */
  title(text: string): void;
};
/** `unsaved`: asked before the person leaves. `close`: the page is taken away. */
export type AdminPageHandle = { unsaved?(): boolean; close?(): void };
/** The `open` export of an app page's script: draws the page into `host` (`OpenAdminPage<HTMLElement>`). */
export type OpenAdminPage<Host> = (host: Host, call: AdminPageCall) => AdminPageHandle | undefined;

const SCREEN_FIELD_KEY = z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/, "Invalid field key");
const SCREEN_CHOICES = z.array(requiredText(60)).min(1).max(30);
const SCREEN_MAX_LENGTH = z.number().int().positive().max(100_000);

/**
 * A media id that a schema screen draws as a photo: a person picks one from the media library or
 * uploads one (ADR 0086). Only a mark for `screenFields`; it checks like any id.
 */
export const PhotoIdSchema = IdSchema.meta({ input: "photo" });

/** An input that holds one value: the only kinds a `group` may hold. */
export const PluginScreenFlatFieldSchema = z.strictObject({
  key: SCREEN_FIELD_KEY,
  label: requiredText(60),
  kind: z.enum(["text", "textarea", "number", "checkbox", "choice", "photo"]),
  choices: SCREEN_CHOICES.optional(),
  maxLength: SCREEN_MAX_LENGTH.optional(),
});
export type PluginScreenFlatField = z.infer<typeof PluginScreenFlatFieldSchema>;

/**
 * One input of a schema screen's edit form: `text` (one line), `textarea`, `number`, `checkbox`,
 * `choice` (one of `choices`), `photo` (a media id, picked or uploaded from the media library), `list` (several values of kind `item`, at most `maxItems`; a list of
 * `choice` items picks from `choices`) or `group` (an object drawn as its own one-value `fields`).
 * Lists of objects and groups in groups are not drawn. The plugin's Zod schema still checks every
 * save; this only draws the form.
 */
export const PluginScreenFieldSchema = z.strictObject({
  key: SCREEN_FIELD_KEY,
  label: requiredText(60),
  kind: z.enum(["text", "textarea", "number", "checkbox", "choice", "photo", "list", "group"]),
  choices: SCREEN_CHOICES.optional(),
  maxLength: SCREEN_MAX_LENGTH.optional(),
  item: z.enum(["text", "number", "choice"]).optional(),
  maxItems: z.number().int().min(1).max(100).optional(),
  fields: z.array(PluginScreenFlatFieldSchema).min(1).max(20).optional(),
});
export type PluginScreenField = z.infer<typeof PluginScreenFieldSchema>;

/**
 * An admin screen drawn from a plugin content type: a list of its items and an edit form. The admin
 * panel draws every screen the same way, so a plugin ships no admin code for it.
 */
export const PluginScreenSchema = z.strictObject({
  name: SCREEN_NAME,
  label: requiredText(40),
  fields: z.array(PluginScreenFieldSchema).min(1).max(30),
});
export type PluginScreen = z.infer<typeof PluginScreenSchema>;

/** A status of a form entry in an inbox (`new`, `used`, `dismissed`, …). */
export const InboxStatusSchema = z.string().regex(/^[a-z][a-z0-9-]{0,20}$/, "Invalid status");

/**
 * An inbox for a plugin form's entries (`/apps/<id>/inbox/<form>`): the list, an entry's fields and
 * its status. `post`: an entry can become a post draft. The first status is a new entry's.
 */
export const PluginInboxSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9-]{0,30}$/, "Invalid form name"),
  label: requiredText(40),
  statuses: z.array(InboxStatusSchema).min(2).max(8),
  fields: z.array(PluginScreenFieldSchema).min(1).max(30),
  post: z.boolean(),
});
export type PluginInbox = z.infer<typeof PluginInboxSchema>;

/** One entry as the inbox shows it: the parsed fields, never the sender's hash. */
export type InboxEntry = {
  id: string;
  data: unknown;
  status: string;
  createdAt: string;
  postId: string | null;
  /** The names of its private photos (ADR 0051): only in the admin, for people who may see them. */
  photos?: string[];
};

/** `GET …/inbox/<form>/entries`: newest first, one status or all. The cursor is `<createdAt>|<id>`. */
export const InboxListQuerySchema = PaginationQuerySchema.extend({
  cursor: CursorSchema.optional(),
  status: InboxStatusSchema.optional(),
});
export type InboxListQuery = z.infer<typeof InboxListQuerySchema>;

/** `PUT …/inbox/<form>/entries/<id>`: the entry's new status. */
export const InboxStatusInputSchema = z.strictObject({ status: InboxStatusSchema });

/**
 * What the owner reads on the Apps screen: a plain name, one "What is this?" sentence, what
 * the app adds to the site or the admin, an icon name and, when it has one, the admin path of its own screen.
 */
export const PluginAboutSchema = z.strictObject({
  name: requiredText(40),
  what: requiredText(160),
  adds: requiredText(160),
  icon: z
    .string()
    .max(30)
    .regex(/^[a-z][a-z0-9-]*$/, "Invalid icon"),
  screen: z
    .string()
    .max(100)
    .regex(/^(\/[a-z0-9-]+)+$/, "Invalid screen path")
    .optional(),
});
export type PluginAbout = z.infer<typeof PluginAboutSchema>;

/** One plugin this site may have, as the admin panel sees it. `admin`, `screens` and `settings` are empty while it is off. */
export const PluginInfoSchema = z.object({
  id: PluginIdSchema,
  about: PluginAboutSchema,
  version: z.string(),
  plan: PluginPlanSchema,
  status: PluginStatusSchema,
  /** The pages it draws itself; empty while the plugin is off. */
  admin: z.array(PluginAdminPageSchema),
  /** Schema screens; empty while the plugin is off. */
  screens: z.array(PluginScreenSchema),
  /** The settings form (`/apps/<id>/settings`); empty while the plugin is off or has none. */
  settings: z.array(PluginScreenFieldSchema),
  /** The form inboxes; empty while the plugin is off. */
  inboxes: z.array(PluginInboxSchema),
  /**
   * Its extra fields on core posts (drawn in the post's fields form); null while off or none.
   * `perLocale`: one value per translation of the post, saved as `{ <locale>: value }` (ADR 0059).
   */
  postFields: z
    .object({ label: requiredText(40), fields: z.array(PluginScreenFieldSchema), perLocale: z.boolean() })
    .nullable(),
});

/** Body of `PUT /api/admin/plugins/<id>`. */
export const PluginSwitchSchema = z.strictObject({ on: z.boolean() });

/** `/api/admin/posts/<id>/plugin-fields/<plugin>`. */
export const PostPluginFieldsParamSchema = z.object({ id: IdSchema, plugin: PluginIdSchema });
/** The body of that `PUT`: an object; the plugin's own schema checks what is in it. */
export const PostPluginFieldsBodySchema = z.record(z.string().max(40), z.unknown());
export type PluginInfo = z.infer<typeof PluginInfoSchema>;

/**
 * Field names the theme check trusts as a whole link (`url`, `href`) or a load (`src`, `srcset`), any
 * case: only core may make them. The render check and plugin words both read this one list.
 */
export const LINK_FIELD_NAMES = ["url", "href", "src", "srcset"] as const;
/** Most words one plugin adds, and the longest text (ADR 0059). */
export const PLUGIN_WORDS_MAX = 50;
export const PLUGIN_WORD_CHARS = 200;
/** A plugin word's key: a plain name, never printed raw (`…Html`) nor read as a link or load field. */
export const PluginWordKeySchema = z
  .string()
  .regex(/^[a-z][A-Za-z0-9]{0,39}$/, "a plain name")
  .refine((k) => !k.endsWith("Html"), "never ends in Html")
  .refine((k) => !(LINK_FIELD_NAMES as readonly string[]).includes(k.toLowerCase()), "a link field name");
/** `ctx.words.add`: 1 to 50 keys, each a text of 1 to 200 characters in every supported locale. */
export const PluginWordsSchema = z
  .record(
    PluginWordKeySchema,
    z.strictObject(
      Object.fromEntries(
        LocaleSchema.options.map((l) => [l, z.string().trim().min(1).max(PLUGIN_WORD_CHARS)]),
      ) as Record<Locale, z.ZodString>,
    ),
  )
  .refine((w) => {
    const n = Object.keys(w).length;
    return n > 0 && n <= PLUGIN_WORDS_MAX;
  }, `1 to ${PLUGIN_WORDS_MAX} words`);
