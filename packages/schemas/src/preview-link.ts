import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema } from "./common.js";

/** Days a guest preview link lasts when the person does not choose. */
export const PREVIEW_LINK_DEFAULT_DAYS = 7;
/** The longest a guest preview link may last. */
export const PREVIEW_LINK_MAX_DAYS = 30;

/** What a guest preview link shows: one draft post, page or plugin item (of a type with a public page). */
export const PreviewTargetKindSchema = z.enum(["post", "page", "item"]);
export type PreviewTargetKind = z.infer<typeof PreviewTargetKindSchema>;

/**
 * The secret of a guest preview link as it comes from the address: 32 random bytes as base64url
 * (43 characters). Checked before any database read, so odd input costs nothing.
 */
export const PreviewTokenSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/, "Invalid link");

export const CreatePreviewLinkInputSchema = z.object({
  kind: PreviewTargetKindSchema,
  id: IdSchema,
  locale: LocaleSchema,
  days: z.number().int().min(1).max(PREVIEW_LINK_MAX_DAYS).default(PREVIEW_LINK_DEFAULT_DAYS),
});
export type CreatePreviewLinkInput = z.input<typeof CreatePreviewLinkInputSchema>;

export const PreviewLinkListQuerySchema = z.object({ kind: PreviewTargetKindSchema, id: IdSchema });
export type PreviewLinkListQuery = z.infer<typeof PreviewLinkListQuerySchema>;

/** A link as the admin lists it: never its secret, which is not stored. */
export const PreviewLinkSchema = z.object({
  id: IdSchema,
  kind: PreviewTargetKindSchema,
  targetId: IdSchema,
  locale: LocaleSchema,
  createdBy: IdSchema,
  createdAt: DateTimeSchema,
  expiresAt: DateTimeSchema,
});
export type PreviewLink = z.infer<typeof PreviewLinkSchema>;

/** The answer to "share": the link and its address, shown this one time only. */
export const CreatedPreviewLinkSchema = z.object({
  link: PreviewLinkSchema,
  /** The address on the admin host, `/preview/draft/<token>`. */
  path: z.string(),
});
export type CreatedPreviewLink = z.infer<typeof CreatedPreviewLinkSchema>;

/** Where guest previews are served on the admin host. */
export const GUEST_PREVIEW_PREFIX = "/preview/draft/";
