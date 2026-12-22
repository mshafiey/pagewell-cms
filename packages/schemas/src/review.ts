import { z } from "zod";
import { DateTimeSchema, IdSchema, type Locale, LocaleSchema } from "./common.js";
import { ProposalKindSchema, ProposalSchema } from "./proposal.js";

/** One thing that waits for a person: a post or page in review, or the Business and voice draft. */
export const ApprovalItemSchema = z.object({
  type: z.enum(["post", "page", "profile", "proposal"]),
  /** `null` for the profile draft (there is only one). */
  id: IdSchema.nullable(),
  title: z.string(),
  /** What the sender asked for (often the AI's note); `null` when there is none. */
  note: z.string().nullable(),
  at: DateTimeSchema,
  /** The sender asked to make this page the home page (the screen shows the tick, on). */
  makeHome: z.boolean().optional(),
  /** An AI client sent it. */
  byAi: z.boolean().optional(),
  /** With type `proposal`: what the AI suggests (the list shows it as a card with its own buttons). */
  proposal: ProposalSchema.optional(),
  /** A menu proposal whose menu a person changed since: it cannot be approved, only sent back. */
  old: z.boolean().optional(),
  /** A menu proposal's linked pages and posts that visitors do not see yet (not published). */
  notLive: z.array(IdSchema).optional(),
});
export type ApprovalItem = z.infer<typeof ApprovalItemSchema>;

/** Newest first. `more`: there are more waiting posts or pages than the list shows. */
export const ApprovalListSchema = z.object({ items: z.array(ApprovalItemSchema), more: z.boolean() });
export type ApprovalList = z.infer<typeof ApprovalListSchema>;

/** One changed part of a waiting item, as lines of plain text before and after. */
export const ReviewChangeSchema = z.object({
  label: z.string(),
  kind: z.enum(["new", "changed", "removed"]),
  before: z.array(z.string()),
  after: z.array(z.string()),
});
export type ReviewChange = z.infer<typeof ReviewChangeSchema>;

/** What a waiting post or page would change, per language. `isNew`: it was never live. */
export const ReviewChangesSchema = z.object({
  type: z.enum(["post", "page"]),
  id: IdSchema,
  status: z.string(),
  title: z.string(),
  isNew: z.boolean(),
  languages: z.array(z.object({ locale: z.string(), changes: z.array(ReviewChangeSchema) })),
  /** Changed things the lines do not show (cover photo, category, tags): "open it in the editor". */
  other: z.array(z.string()),
  /** The version these lines show; Approve sends it back, so a later change is never approved unseen. */
  updatedAt: DateTimeSchema,
  /** When it was changed after it was sent for review; left out = as it was sent. */
  changedAt: DateTimeSchema.optional(),
  /** A proposed change whose live post or page was changed since: it cannot be approved. */
  old: z.boolean().optional(),
});
export type ReviewChanges = z.infer<typeof ReviewChangesSchema>;

/** Route params of the review view's read: one waiting post or page. */
export const ReviewItemParamSchema = z.object({ type: z.enum(["post", "page"]), id: IdSchema });

/** Which language the preview of a waiting page shows; left out: the first one it is written in. */
export const WaitingPageQuerySchema = z.strictObject({ locale: LocaleSchema.optional() });

/** A waiting page as visitors will see it. */
export type WaitingPagePreview = {
  /** A whole document for a sandboxed frame. */
  html: string;
  locale: Locale;
  /** The site languages the page is written in. */
  locales: Locale[];
  /** The version drawn: the same as in `ReviewChanges` when it is the one the person approves. */
  updatedAt: string;
};

/** What the AI sent and where it stands: waiting for a person, or sent back with a reason. */
export const PendingReviewSchema = z.object({
  type: z.enum(["post", "page", "profile", "proposal"]),
  /** With type `proposal`: what was proposed. */
  kind: ProposalKindSchema.optional(),
  /** A menu proposal whose menu changed since: propose it again from the menu as it is now. */
  old: z.boolean().optional(),
  /** With a menu proposal: which menu and language. */
  menuId: IdSchema.optional(),
  locale: LocaleSchema.optional(),
  /**
   * With a menu proposal: the pages and posts it adds links to that wait for review.
   * The owner approves these first, else visitors do not see the links.
   */
  needsFirst: z
    .array(z.object({ type: z.enum(["page", "post"]), id: IdSchema, title: z.string() }))
    .optional(),
  id: IdSchema.nullable(),
  title: z.string(),
  status: z.enum(["waiting", "sent_back"]),
  /** The note sent with it (waiting) or the person's reason (sent back). */
  note: z.string().nullable(),
  /** The same text under a clear name: `submitNote` while waiting, `reason` when sent back. */
  submitNote: z.string().nullable(),
  reason: z.string().nullable(),
  /** A waiting item that was changed after it was sent; the owner sees the changed version. */
  changedAfterSubmit: z.boolean(),
  updatedAt: DateTimeSchema,
});
export type PendingReview = z.infer<typeof PendingReviewSchema>;
