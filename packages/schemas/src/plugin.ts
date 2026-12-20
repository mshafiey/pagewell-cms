import { z } from "zod";
import { cappedRecord, requiredText, SlugSchema } from "./common.js";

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

/** A page a plugin adds to the admin panel: `route` is the path below `/plugins/<id>` (empty = its root). */
export const PluginAdminExtensionSchema = z.object({
  route: z
    .string()
    .max(100)
    .regex(/^(\/[a-z0-9-]+)*$/, "Invalid route"),
  label: requiredText(40),
});
export type PluginAdminExtension = z.infer<typeof PluginAdminExtensionSchema>;

/**
 * One input of a schema screen's edit form: `text` (one line), `textarea`, `number`, `checkbox`, or
 * `choice` (one of `choices`). The plugin's Zod schema still checks every save; this only draws the form.
 */
export const PluginScreenFieldSchema = z.strictObject({
  key: z.string().regex(/^[a-zA-Z][a-zA-Z0-9]{0,39}$/, "Invalid field key"),
  label: requiredText(60),
  kind: z.enum(["text", "textarea", "number", "checkbox", "choice"]),
  choices: z.array(requiredText(60)).min(1).max(30).optional(),
  maxLength: z.number().int().positive().max(100_000).optional(),
});
export type PluginScreenField = z.infer<typeof PluginScreenFieldSchema>;

/**
 * An admin screen drawn from a plugin content type: a list of its items and an edit form. The admin
 * panel draws every screen the same way, so a plugin ships no admin code for it.
 */
export const PluginScreenSchema = z.strictObject({
  name: z.string().regex(/^[a-z][a-z0-9-]{0,30}$/, "Invalid screen name"),
  label: requiredText(40),
  fields: z.array(PluginScreenFieldSchema).min(1).max(30),
});
export type PluginScreen = z.infer<typeof PluginScreenSchema>;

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
  admin: z.array(PluginAdminExtensionSchema),
  /** Schema screens; empty while the plugin is off. */
  screens: z.array(PluginScreenSchema),
  /** The settings form (`/apps/<id>/settings`); empty while the plugin is off or has none. */
  settings: z.array(PluginScreenFieldSchema),
});
export type PluginInfo = z.infer<typeof PluginInfoSchema>;
