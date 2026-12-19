import { z } from "zod";
import { BlockEnvelopeSchema } from "./block.js";
import {
  ContentStatusSchema,
  DateTimeSchema,
  IdSchema,
  LocaleSchema,
  optionalText,
  requiredText,
  SlugSchema,
  translations,
} from "./common.js";
import { PostListQuerySchema } from "./post.js";
import { ReviewNoteSchema } from "./review-note.js";

/** Blocks per page translation (also enforced on single block changes). */
export const PAGE_BLOCKS_MAX = 50;

export const PageTranslationSchema = z.object({
  locale: LocaleSchema,
  title: requiredText(200),
  slug: SlugSchema,
  // Shape only. The service checks each block against the block registry.
  // Unique ids: the renderer builds element ids (switches, tabs) from them.
  blocks: z
    .array(BlockEnvelopeSchema)
    .max(PAGE_BLOCKS_MAX)
    .refine((list) => new Set(list.map((b) => b.id)).size === list.length, "Duplicate block id"),
  seoTitle: optionalText(70),
  seoDescription: optionalText(160),
});
export type PageTranslation = z.infer<typeof PageTranslationSchema>;

export const PageSchema = z.object({
  id: IdSchema,
  status: ContentStatusSchema,
  authorId: IdSchema,
  /** The page served at "/". At most one page has it. */
  isHome: z.boolean(),
  publishAt: DateTimeSchema.nullable(),
  publishedAt: DateTimeSchema.nullable(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
  trashedAt: DateTimeSchema.nullable(),
  reviewNote: ReviewNoteSchema.nullable().optional(),
  translations: translations(PageTranslationSchema),
});
export type Page = z.infer<typeof PageSchema>;

export const CreatePageInputSchema = z.object({
  translations: translations(PageTranslationSchema),
});
export type CreatePageInput = z.infer<typeof CreatePageInputSchema>;

export const UpdatePageInputSchema = CreatePageInputSchema.partial();
export type UpdatePageInput = z.infer<typeof UpdatePageInputSchema>;

/** Same filters as posts, without category and author. Cursor is `<updatedAt>|<id>`. */
export const PageListQuerySchema = PostListQuerySchema.omit({ categoryId: true, authorId: true });
export type PageListQuery = z.infer<typeof PageListQuerySchema>;

// Change single blocks of one translation by block id (the AI). Applied in order, all or nothing.
const after = IdSchema.nullable()
  .optional()
  .describe("Put it after this block id; null = first; left out = last");
const target = { locale: LocaleSchema, id: IdSchema.describe("The block id (from get_page)") };
export const PageBlockChangeSchema = z.discriminatedUnion("op", [
  z.object({ op: z.literal("add_block"), locale: LocaleSchema, block: BlockEnvelopeSchema, after }),
  z.object({ op: z.literal("move_block"), ...target, after }),
  z.object({
    op: z.literal("update_block"),
    ...target,
    data: z
      .record(z.string(), z.unknown())
      .optional()
      .describe(
        "Top-level fields to set; fields left out stay as they are, a nested value is replaced whole",
      ),
    // Show or hide a block without sending the whole page.
    hidden: z.boolean().optional().describe("true: visitors do not see the block. Send data, hidden or both"),
  }),
  z.object({ op: z.literal("remove_block"), ...target }),
]);
export type PageBlockChange = z.infer<typeof PageBlockChangeSchema>;
