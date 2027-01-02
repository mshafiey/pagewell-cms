import { z } from "zod";
import {
  ContentStatusSchema,
  DateTimeSchema,
  IdSchema,
  LocaleSchema,
  multilineText,
  optionalText,
  requiredText,
  SlugSchema,
  translations,
  uniqueIds,
} from "./common.js";
import { CursorSchema, PaginationQuerySchema } from "./pagination.js";
import { ReviewNoteSchema } from "./review-note.js";
import { RichTextDocSchema } from "./rich-text.js";

export const PostTranslationSchema = z.object({
  locale: LocaleSchema,
  title: requiredText(200),
  slug: SlugSchema,
  summary: optionalText(500),
  body: RichTextDocSchema,
  seoTitle: optionalText(70),
  seoDescription: optionalText(160),
});
export type PostTranslation = z.infer<typeof PostTranslationSchema>;

export const PostSchema = z.object({
  id: IdSchema,
  status: ContentStatusSchema,
  authorId: IdSchema,
  categoryId: IdSchema.nullable(),
  tagIds: uniqueIds(20),
  coverMediaId: IdSchema.nullable(),
  /** Marked as important: a slider or a plugin section can show only these. */
  featured: z.boolean(),
  publishAt: DateTimeSchema.nullable(),
  publishedAt: DateTimeSchema.nullable(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
  trashedAt: DateTimeSchema.nullable(),
  reviewNote: ReviewNoteSchema.nullable().optional(),
  translations: translations(PostTranslationSchema),
});
export type Post = z.infer<typeof PostSchema>;

// Status and publish time change only through workflow actions, never through create/update.
export const CreatePostInputSchema = z.object({
  categoryId: IdSchema.nullable().optional(),
  tagIds: uniqueIds(20).optional(),
  coverMediaId: IdSchema.nullable().optional(),
  featured: z.boolean().optional(),
  translations: translations(PostTranslationSchema),
});
export type CreatePostInput = z.infer<typeof CreatePostInputSchema>;

/**
 * One language of a post draft a plugin makes from its own data (a reader's tip, an enquiry).
 * `bodyText` is plain text (blank lines part paragraphs), never markup; or send `body` as rich text.
 * Without `slug`, core makes one from the title.
 */
export const PluginPostTranslationSchema = z
  .strictObject({
    locale: LocaleSchema,
    title: requiredText(200),
    slug: SlugSchema.optional(),
    summary: optionalText(500),
    body: RichTextDocSchema.optional(),
    bodyText: multilineText(20_000),
  })
  .refine((t) => !(t.body && t.bodyText), { message: "Send body or bodyText, not both", path: ["bodyText"] });
export type PluginPostTranslation = z.infer<typeof PluginPostTranslationSchema>;

/** A post draft from a plugin (`createPostDraft`): always a draft; a person publishes it. */
export const PluginPostDraftSchema = z.strictObject({
  categoryId: IdSchema.nullable().optional(),
  tagIds: uniqueIds(20).optional(),
  coverMediaId: IdSchema.nullable().optional(),
  translations: translations(PluginPostTranslationSchema),
});
export type PluginPostDraft = z.input<typeof PluginPostDraftSchema>;

export const UpdatePostInputSchema = CreatePostInputSchema.partial();
export type UpdatePostInput = z.infer<typeof UpdatePostInputSchema>;

/** `PUT posts/:id`: `baseRevision` is the `updatedAt` the person opened; changed since → conflict. */
export const UpdatePostBodySchema = UpdatePostInputSchema.extend({ baseRevision: DateTimeSchema.optional() });

/** Filters for the admin list. The cursor is `<updatedAt>|<id>`, made by the list API. */
export const PostListQuerySchema = PaginationQuerySchema.extend({
  cursor: CursorSchema.optional(),
  status: ContentStatusSchema.optional(),
  locale: LocaleSchema.optional(),
  categoryId: IdSchema.optional(),
  authorId: IdSchema.optional(),
  /** Matches the title or the summary (normalized). */
  q: z.string().trim().min(1).max(100).optional(),
  /** `true` lists the trash instead of live posts. */
  trashed: z.enum(["true", "false"]).default("false"),
  /** `true` keeps only entries an AI assistant created or changed (seen in the audit log). */
  ai: z.enum(["true", "false"]).default("false"),
});
export type PostListQuery = z.infer<typeof PostListQuerySchema>;

/** `publishAt` is required for `scheduled` (and only allowed there). */
export const PostTransitionInputSchema = z.object({
  to: ContentStatusSchema,
  publishAt: DateTimeSchema.optional(),
  /** With `in_review` (a note for the reviewer) or `draft` (the reason it was sent back). */
  note: optionalText(1000),
  /** With `in_review` and a note, on a page: ask the owner to make it the home page. */
  makeHome: z.boolean().optional(),
  /** The `updatedAt` the person saw (the review view sends it); changed since → conflict. */
  baseRevision: DateTimeSchema.optional(),
});
export type PostTransitionInput = z.infer<typeof PostTransitionInputSchema>;

export const PostRevisionSchema = z.object({
  id: IdSchema,
  authorId: IdSchema.nullable(),
  viaAi: z.boolean(),
  createdAt: DateTimeSchema,
});
export type PostRevision = z.infer<typeof PostRevisionSchema>;

export const RevisionParamSchema = z.object({ id: IdSchema, revisionId: IdSchema });

const count = z.number().int().min(0);

/** Live posts per status, plus the trash and the live drafts an AI touched (list tabs, dashboard). */
export const PostCountsSchema = z.object({
  draft: count,
  in_review: count,
  scheduled: count,
  published: count,
  trash: count,
  aiDraft: count,
});
export type PostCounts = z.infer<typeof PostCountsSchema>;
