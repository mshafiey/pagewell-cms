import { z } from "zod";
import { BlockEnvelopeSchema } from "./block.js";
import { BusinessProfileSchema } from "./business.js";
import { ContentStatusSchema, DateTimeSchema, IdSchema, LocaleSchema, SlugSchema } from "./common.js";
import { ContentTypeIdSchema } from "./item.js";
import { MediaAltSchema, MediaSchema } from "./media.js";
import { MenuSchema } from "./menu.js";
import { MessageKindSchema, MessageStatusSchema } from "./messages.js";
import { PAGE_BLOCKS_MAX, PageTranslationSchema } from "./page.js";
import { PluginIdSchema } from "./plugin.js";
import { PostTranslationSchema } from "./post.js";
import { RedirectSchema } from "./redirect.js";
import { ReviewNoteSchema } from "./review-note.js";
import { CategorySchema, TermTranslationSchema } from "./taxonomy.js";

// The rows of an export file, one schema per table: how a restore reads them. A file is untrusted input, so an
// unknown column is refused. What depends on other rows or on plugins is checked in `@pagewell/core`.

/** A person's id, of any form: accounts are not restored, so a restore replaces it with one of an account here. */
const person = z.string().max(60);
const personOrNobody = person.nullable();
/** An empty optional text is stored as null. */
const text = <T extends z.ZodType>(schema: T) => schema.nullable();
const data = z.record(z.string().max(100), z.unknown());

const entry = {
  id: IdSchema,
  status: ContentStatusSchema,
  authorId: person,
  publishAt: DateTimeSchema.nullable(),
  publishedAt: DateTimeSchema.nullable(),
  createdAt: DateTimeSchema,
  updatedAt: DateTimeSchema,
  trashedAt: DateTimeSchema.nullable(),
  reviewNote: ReviewNoteSchema.nullable(),
};
const seo = {
  seoTitle: text(PostTranslationSchema.shape.seoTitle),
  seoDescription: text(PostTranslationSchema.shape.seoDescription),
};
const term = { ...TermTranslationSchema.shape, description: text(TermTranslationSchema.shape.description) };
const { alt: _alt, ...mediaFields } = MediaSchema.shape;

export const EXPORT_ROW_SCHEMAS = {
  settings: z.strictObject({
    key: z.string().max(60),
    value: z.unknown(),
    updatedAt: DateTimeSchema,
    updatedBy: personOrNobody,
  }),
  categories: z.strictObject({
    id: IdSchema,
    parentId: IdSchema.nullable(),
    icon: CategorySchema.shape.icon,
    color: CategorySchema.shape.color,
  }),
  category_translations: z.strictObject({ categoryId: IdSchema, ...term }),
  tags: z.strictObject({ id: IdSchema }),
  tag_translations: z.strictObject({ tagId: IdSchema, ...term }),
  menus: z.strictObject({ ...MenuSchema.shape, updatedAt: DateTimeSchema }),
  /** `data` is a `List`, `files` are a theme's: core checks both with the rules of the editor. */
  lists: z.strictObject({ id: IdSchema, data: z.unknown(), updatedAt: DateTimeSchema }),
  themes: z.strictObject({
    id: z.literal("live"),
    name: z.unknown(),
    files: z.unknown(),
    updatedAt: DateTimeSchema,
  }),
  business_profile: z.strictObject({
    id: z.literal(1),
    live: BusinessProfileSchema,
    liveUpdatedAt: DateTimeSchema.nullable(),
    liveUpdatedBy: personOrNobody,
    draft: BusinessProfileSchema.nullable(),
    draftUpdatedAt: DateTimeSchema.nullable(),
    draftUpdatedBy: personOrNobody,
  }),
  redirects: z.strictObject({
    id: IdSchema,
    fromPath: RedirectSchema.shape.from,
    toPath: RedirectSchema.shape.to,
    status: RedirectSchema.shape.status,
    createdAt: DateTimeSchema,
  }),
  posts: z.strictObject({
    ...entry,
    type: z.literal("post"),
    categoryId: IdSchema.nullable(),
    coverMediaId: IdSchema.nullable(),
    /** Files from before this column do not have it. */
    featured: z.boolean().default(false),
  }),
  post_translations: z.strictObject({
    postId: IdSchema,
    ...PostTranslationSchema.shape,
    summary: text(PostTranslationSchema.shape.summary),
    ...seo,
  }),
  post_tags: z.strictObject({ postId: IdSchema, tagId: IdSchema }),
  post_plugin_fields: z.strictObject({
    postId: IdSchema,
    pluginId: PluginIdSchema,
    data,
    updatedAt: DateTimeSchema,
  }),
  pages: z.strictObject({ ...entry, isHome: z.boolean() }),
  page_translations: z.strictObject({
    pageId: IdSchema,
    ...PageTranslationSchema.shape,
    /** The type and data of each are checked by core's block registry. */
    blocks: z.array(z.strictObject(BlockEnvelopeSchema.shape)).max(PAGE_BLOCKS_MAX),
    ...seo,
  }),
  form_messages: z.strictObject({
    id: IdSchema,
    name: z.string().max(100),
    email: z.email().max(254),
    message: z.string().max(2000),
    locale: LocaleSchema,
    kind: MessageKindSchema,
    status: MessageStatusSchema,
    ipHash: z.string().max(200),
    createdAt: DateTimeSchema,
  }),
  items: z.strictObject({
    id: IdSchema,
    type: ContentTypeIdSchema,
    locale: LocaleSchema,
    slug: SlugSchema,
    draft: data,
    published: data.nullable(),
    publishedAt: DateTimeSchema.nullable(),
    createdBy: person,
    createdAt: DateTimeSchema,
    updatedBy: person,
    updatedAt: DateTimeSchema,
    trashedAt: DateTimeSchema.nullable(),
  }),
  media: z
    .strictObject({
      ...mediaFields,
      uploadedBy: person,
      contentHash: z
        .string()
        .regex(/^[0-9a-f]{64}$/, "Invalid hash")
        .nullable(),
      deletedAt: DateTimeSchema.nullable(),
      /** Bytes of the stored copies. A file made before this field has none: each copy then counts as its photo. */
      variantBytes: z.number().int().min(0).optional(),
    })
    .transform((row) => ({ ...row, variantBytes: row.variantBytes ?? row.size * row.variants.length })),
  media_translations: z.strictObject({ mediaId: IdSchema, ...MediaAltSchema.shape }),
};

export type ExportRowTable = keyof typeof EXPORT_ROW_SCHEMAS;
export type ExportRows = { [T in ExportRowTable]: z.infer<(typeof EXPORT_ROW_SCHEMAS)[T]>[] };

/** Rows in one table: far above any real site, and few enough to check in one go. */
export const EXPORT_ROWS_MAX = 100_000;

/**
 * The outside of an export file. `users` is read only to find an author's own account on the new site
 * (`username` or `email`); nothing of it is stored, so it is not checked further.
 */
export const SiteExportFileSchema = z.object({
  format: z.literal("pagewell-export", "This is not a Pagewell export file"),
  version: z.literal(1, "This version of the export file is not known here: update Pagewell first"),
  exportedAt: DateTimeSchema,
  tables: z.record(
    z.string().max(60),
    z.array(z.unknown()).max(EXPORT_ROWS_MAX, `More than ${EXPORT_ROWS_MAX} rows: too many for one site`),
  ),
});
export type SiteExportFile = z.infer<typeof SiteExportFileSchema>;
