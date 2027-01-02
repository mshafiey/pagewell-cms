import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, requiredText, translations } from "./common.js";
import { MediaMimeTypeSchema, UpdateMediaInputSchema } from "./media.js";
import { CreatePageInputSchema, PageBlockChangeSchema } from "./page.js";
import { CreatePostInputSchema, PostTranslationSchema } from "./post.js";
import { RichTextDocSchema } from "./rich-text.js";

/** Inputs of the MCP tools that are not a plain core input schema. */
export const McpSearchInputSchema = z.object({
  q: z.string().trim().min(1).max(100),
  locale: LocaleSchema.optional(),
});
/** One guide by id ("write-post", "build-page", ...); an unknown id is a tool error. */
export const McpGuideInputSchema = z.strictObject({ id: z.string().regex(/^[a-z-]{1,40}$/) });

export const McpIdInputSchema = z.object({ id: IdSchema });

/** `get_page`: the whole page, or a short outline of its blocks. */
export const McpGetPageInputSchema = McpIdInputSchema.extend({
  as: z
    .enum(["full", "outline"])
    .optional()
    .describe('"outline" = one line per block (id, type, first text); left out = the full page'),
});

/** The AI may send Markdown; 30 KB keeps the conversion inside the CPU budget. */
export const MCP_MARKDOWN_MAX = 30_000;

/** A post translation from the AI: `body` (rich text JSON) or `bodyMarkdown`, exactly one. */
const McpPostTranslationFields = PostTranslationSchema.extend({
  // `type` is for the tool schema: a field without one is another thing an AI app may refuse.
  body: RichTextDocSchema.optional().meta({
    type: "object",
    description:
      'Rich text JSON: {"type":"doc","content":[{"type":"paragraph","content":[{"type":"text","text":"Hello"}]}]}. Or send bodyMarkdown instead.',
  }),
  bodyMarkdown: z
    .string()
    .max(MCP_MARKDOWN_MAX)
    .optional()
    .describe(
      "The body as Markdown (≤ 30 KB): headings, **bold**, *italic*, links, lists, > quotes, ![alt](media:<id>).",
    ),
});
export const McpPostTranslationSchema = McpPostTranslationFields.refine(
  (t) => (t.body === undefined) !== (t.bodyMarkdown === undefined),
  { message: "Send body or bodyMarkdown, exactly one", path: ["body"] },
);
/**
 * On an update the body may be left out (the old one stays), so a title change is one small call.
 * Title and slug too, for a language the post has; a new language needs them (`withOldBodies`).
 */
const McpPostTranslationUpdateSchema = McpPostTranslationFields.partial({ title: true, slug: true }).refine(
  (t) => t.body === undefined || t.bodyMarkdown === undefined,
  { message: "Send body or bodyMarkdown, not both", path: ["body"] },
);
export type McpPostTranslation = z.infer<typeof McpPostTranslationSchema>;
export type McpPostTranslationUpdate = z.infer<typeof McpPostTranslationUpdateSchema>;

/** Only read while Business and voice is empty; never stored. */
const skipProfile = z
  .boolean()
  .optional()
  .describe('Send true only after the owner said "skip" to the business interview.');

export const McpCreatePostInputSchema = CreatePostInputSchema.extend({
  translations: translations(McpPostTranslationSchema),
  skipProfile,
});
export const McpCreatePageInputSchema = CreatePageInputSchema.extend({ skipProfile });
export const McpUpdateDraftPostInputSchema = McpIdInputSchema.extend({
  ...McpCreatePostInputSchema.omit({ skipProfile: true }).partial().shape,
  translations: translations(McpPostTranslationUpdateSchema).optional(),
  /** The `updatedAt` the AI read; if a person changed the post since, it is refused. */
  baseRevision: DateTimeSchema.optional().describe(
    "The updatedAt you read (get_post or the last answer). If someone changed the post since, nothing is saved.",
  ),
});
/** A whole page (all translations with all blocks) replaces the draft; `baseRevision` like posts. */
export const McpUpdateDraftPageInputSchema = McpIdInputSchema.extend({
  translations: CreatePageInputSchema.shape.translations
    .optional()
    .describe("The whole page: every translation with every block. Or send `changes` instead."),
  changes: z
    .array(PageBlockChangeSchema)
    .min(1)
    .max(50)
    .optional()
    .describe("Change single blocks by id, in order, all or nothing (instead of `translations`)."),
  baseRevision: DateTimeSchema.optional().describe(
    "The updatedAt you read (get_page or the last answer). If someone changed the page since, nothing is saved.",
  ),
}).superRefine((v, ctx) => {
  // One text for each case, so "not both" is never said to an AI that sent neither.
  const sent = [v.translations, v.changes].filter((field) => field !== undefined).length;
  if (sent === 1) return;
  const message =
    sent === 0
      ? "Send translations (the whole page) or changes (single blocks)."
      : "Send translations (the whole page) or changes (single blocks): one of them, not both.";
  ctx.addIssue({ code: "custom", message, path: ["changes"] });
});

/**
 * A changed version of a LIVE post for the owner to approve, checked as `update_draft_post` checks it.
 * A page is changed in the test preview with `change_website`.
 */
export const PAGE_CHANGE_MOVED =
  "A page is changed with change_website now: it goes into the owner's test preview (read it with get_website)";
export const McpProposeChangeInputSchema = z
  .object({
    type: z.enum(["post", "page"]).describe('"post": a live post. A page is changed with change_website.'),
    id: IdSchema,
    note: requiredText(500).describe("One short sentence for the owner: what you changed and why."),
    proposalId: IdSchema.optional().describe(
      "Only to change a proposal the owner sent back (or one that still waits): its id. Left out: a new proposal.",
    ),
    baseRevision: DateTimeSchema.optional().describe("The updatedAt you read (get_post)."),
    translations: z
      .array(z.record(z.string(), z.unknown()))
      .optional()
      .describe("As in update_draft_post (only the languages and fields that change)."),
    categoryId: IdSchema.nullable().optional(),
    tagIds: z.array(IdSchema).max(20).optional(),
    coverMediaId: IdSchema.nullable().optional(),
    featured: z.boolean().optional(),
  })
  .transform(({ type, note, proposalId, ...postFields }, ctx) => {
    if (type === "page") {
      ctx.addIssue({ code: "custom", message: PAGE_CHANGE_MOVED, path: ["type"] });
      return z.NEVER;
    }
    const parsed = McpUpdateDraftPostInputSchema.safeParse(postFields);
    if (!parsed.success) {
      for (const issue of parsed.error.issues) {
        ctx.addIssue({ code: "custom", message: issue.message, path: issue.path });
      }
      return z.NEVER;
    }
    return { type, note, proposalId, post: parsed.data };
  });
export const McpGetPostInputSchema = McpIdInputSchema.extend({
  /** "markdown": each body comes back as `bodyMarkdown` (easier to read and edit). */
  as: z.enum(["json", "markdown"]).default("json"),
});
export const McpEmptyInputSchema = z.object({});
export const McpSuggestTagsInputSchema = z.object({ text: z.string().trim().min(1).max(20_000) });

/** A new upload link, or with `uploadId` the photo of one. */
export const McpUploadLinkInputSchema = z.strictObject({
  uploadId: IdSchema.optional().describe(
    "The uploadId an earlier call gave: answers the photo once the owner dropped it",
  ),
});
/** A photo from an https address the owner gave. */
export const McpUploadFromUrlInputSchema = z.strictObject({
  // The service still checks where the address leads before it fetches it.
  url: z
    .string()
    .max(2000)
    .regex(/^https:\/\/[^\s]+$/, "Use a full https address")
    .describe("A full https address of a photo, from the owner"),
});

/** New alt texts for a photo the AI uploaded: the whole list, one text per language. */
export const McpUpdateMediaAltInputSchema = McpIdInputSchema.extend({
  alt: UpdateMediaInputSchema.shape.alt
    .min(1)
    .describe("What is in the photo, one short text per site language. Replaces all alt texts of the photo."),
});

export const MCP_MAX_UPLOAD_BYTES = 700 * 1024;
export const McpUploadMediaInputSchema = z.object({
  postId: IdSchema.optional().describe(
    "A draft post to add it for; left out = the media library (for page blocks)",
  ),
  filename: z.string().min(1).max(200),
  /** Images only: the AI never puts a PDF on the site. */
  mimeType: MediaMimeTypeSchema.exclude(["application/pdf"]),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
  alt: z.array(z.object({ locale: LocaleSchema, alt: z.string().min(1).max(250) })).default([]),
  /** The file, base64 encoded. */
  dataBase64: z
    .string()
    .min(1)
    .max(Math.ceil((MCP_MAX_UPLOAD_BYTES * 4) / 3) + 4),
});

/**
 * `get_site_info`: the short summary, the live Business and voice profile, the voice and look ("brand"), or the
 * profile draft that waits for the owner ("profileDraft").
 */
export const McpSiteInfoPartSchema = z.enum(["summary", "profile", "brand", "profileDraft", "menus", "seo"]);
export type McpSiteInfoPart = z.infer<typeof McpSiteInfoPartSchema>;
export const McpSiteInfoInputSchema = z.object({ part: McpSiteInfoPartSchema.default("summary") });

/** One post or page, by kind and id. */
export const McpReviewItemSchema = z.object({ type: z.enum(["post", "page"]), id: IdSchema });
export type McpReviewItem = z.infer<typeof McpReviewItemSchema>;
/** How many items one `submit_for_review` call may carry (database queries per request). */
export const SUBMIT_MAX_ITEMS = 20;

/** Send a draft for review with a note for the person, or several drafts with one note. */
export const McpSubmitForReviewInputSchema = z
  .object({
    type: McpReviewItemSchema.shape.type.optional(),
    id: IdSchema.optional(),
    items: z
      .array(McpReviewItemSchema)
      .min(1)
      .max(SUBMIT_MAX_ITEMS)
      .optional()
      .describe(
        `Several drafts at once (up to ${SUBMIT_MAX_ITEMS}) with the one note, instead of type and id.`,
      ),
    note: requiredText(1000).describe(
      'What you ask the person, e.g. "Please publish this" or "Publish it and make it the home page".',
    ),
    makeHome: z
      .boolean()
      .optional()
      .describe(
        "One page only (type and id): ask the owner to make it the home page. The owner sees a tick and decides.",
      ),
  })
  .refine((v) => !v.makeHome || v.type === "page", {
    message: 'makeHome goes with one page: send type "page" and its id',
    path: ["makeHome"],
  })
  .refine((v) => (v.items === undefined) !== (v.type === undefined || v.id === undefined), {
    message: "Send type and id (one item), or items (a list), not both",
    path: ["items"],
  })
  .refine((v) => new Set(v.items?.map((i) => `${i.type}:${i.id}`)).size === (v.items?.length ?? 0), {
    message: "The same item is in the list twice",
    path: ["items"],
  });
export type McpSubmitForReviewInput = McpReviewItem & { note: string; makeHome?: boolean };
