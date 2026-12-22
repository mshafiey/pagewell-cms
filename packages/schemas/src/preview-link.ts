import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, plainMultiline } from "./common.js";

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
  /** The guest may also send one answer about the draft (ADR 0061). */
  asksAnswer: z.boolean().default(false),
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
  /** The link asks the guest for one answer. */
  asksAnswer: z.boolean(),
});
export type PreviewLink = z.infer<typeof PreviewLinkSchema>;

/** The answer to "share": the link and its address, shown this one time only. */
export const CreatedPreviewLinkSchema = z.object({
  link: PreviewLinkSchema,
  /** The address on the admin host: `/preview/draft/<token>`, or `/preview/answer/<token>` for an answer link. */
  path: z.string(),
});
export type CreatedPreviewLink = z.infer<typeof CreatedPreviewLinkSchema>;

/** Where guest previews are served on the admin host. */
export const GUEST_PREVIEW_PREFIX = "/preview/draft/";

/** Where a guest sends the one answer of an answer link, on the admin host (ADR 0061). */
export const GUEST_ANSWER_PREFIX = "/preview/answer/";

/** The longest note a guest may add to an answer. */
export const GUEST_NOTE_MAX = 1000;

/** What a guest answers: the draft is fine, or it needs changes. */
export const GuestDecisionSchema = z.enum(["approve", "changes"]);
export type GuestDecision = z.infer<typeof GuestDecisionSchema>;

/**
 * The guest's answer as the form sends it. The note is plain text (no HTML) and is only ever shown
 * escaped. Browsers send textarea line breaks as CRLF; they are kept as `\n`. Empty means no note.
 */
export const GuestAnswerInputSchema = z.object({
  decision: GuestDecisionSchema,
  note: z
    .string()
    .transform((s) => s.replace(/\r\n?/g, "\n"))
    .pipe(plainMultiline(GUEST_NOTE_MAX))
    .transform((s) => s || null)
    .default(null),
});
export type GuestAnswerInput = z.input<typeof GuestAnswerInputSchema>;

/** A guest's answer as the owner and the AI read it. It stays after its link has ended. */
export const GuestAnswerSchema = z.object({
  id: IdSchema,
  /** The link the guest answered through; it has ended. */
  linkId: IdSchema,
  kind: PreviewTargetKindSchema,
  targetId: IdSchema,
  locale: LocaleSchema,
  /** The person who made the link. */
  askedBy: IdSchema,
  decision: GuestDecisionSchema,
  note: z.string().nullable(),
  answeredAt: DateTimeSchema,
});
export type GuestAnswer = z.infer<typeof GuestAnswerSchema>;

/** The newest answers about one draft; `more` when older ones exist that are not in the list. */
export type GuestAnswerList = { answers: GuestAnswer[]; more: boolean };

/**
 * `list_guest_answers`: the answers about one draft post or page. Plugin items are not offered: a plugin
 * hears its items' answers through the `preview_link:answered` hook and reads them with `itemGuestLinks`.
 */
export const McpGuestAnswersInputSchema = z.object({ kind: z.enum(["post", "page"]), id: IdSchema }).strict();
