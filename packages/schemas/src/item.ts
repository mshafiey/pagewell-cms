import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, SlugSchema } from "./common.js";

/** A plugin content type: `<plugin id>:<name>`, for example `faq:question`. */
export const ContentTypeIdSchema = z
  .string()
  .max(63)
  .regex(/^[a-z][a-z0-9-]*:[a-z][a-z0-9-]*$/, "Invalid content type");
export type ContentTypeId = z.infer<typeof ContentTypeIdSchema>;

/**
 * What a draft save sends: no `id` creates an item, an `id` changes that item's draft. `data` is
 * checked by the content type's own fields schema; this schema only bounds its size. With an `id`,
 * `baseRevision` is the `updatedAt` the caller read: changed since → conflict, nothing saved.
 */
export const ItemDraftInputSchema = z.strictObject({
  id: IdSchema.optional(),
  locale: LocaleSchema,
  slug: SlugSchema,
  data: z.record(z.string().max(40), z.unknown()),
  baseRevision: DateTimeSchema.optional(),
});
export type ItemDraftInput = z.infer<typeof ItemDraftInputSchema>;

/** An item of a plugin content type as people and the AI see it: the draft, and whether it is live. */
export const ItemSchema = z.object({
  id: IdSchema,
  type: ContentTypeIdSchema,
  locale: LocaleSchema,
  slug: SlugSchema,
  data: z.record(z.string(), z.unknown()),
  /** `published`: the live copy equals the draft; `changed`: live, with draft changes not yet live. */
  status: z.enum(["draft", "published", "changed"]),
  publishedAt: DateTimeSchema.nullable(),
  updatedAt: DateTimeSchema,
});
export type Item = z.infer<typeof ItemSchema>;

/** A live item for visitors: the published copy only, never the draft. */
export const PublishedItemSchema = z.object({
  id: IdSchema,
  locale: LocaleSchema,
  slug: SlugSchema,
  data: z.record(z.string(), z.unknown()),
  publishedAt: DateTimeSchema,
});
export type PublishedItem = z.infer<typeof PublishedItemSchema>;
