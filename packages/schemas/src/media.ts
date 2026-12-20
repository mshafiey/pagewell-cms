import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, perLocale, requiredText } from "./common.js";
import { PaginationQuerySchema } from "./pagination.js";

// Allow-list. SVG is left out on purpose: it can carry scripts.
export const MediaMimeTypeSchema = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/avif",
  "application/pdf",
]);
export type MediaMimeType = z.infer<typeof MediaMimeTypeSchema>;

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
/** Largest width or height of an image, in pixels. */
export const MEDIA_MAX_PIXELS = 20_000;

/** Max size per type. Images are re-encoded in the browser first, so they stay small. */
export const MEDIA_MAX_BYTES: Record<MediaMimeType, number> = {
  "image/jpeg": 5 * 1024 * 1024,
  "image/png": 5 * 1024 * 1024,
  "image/webp": 5 * 1024 * 1024,
  "image/avif": 5 * 1024 * 1024,
  "application/pdf": MAX_MEDIA_BYTES,
};

/** File name extensions allowed per type. The first one is used in the storage key. */
export const MEDIA_EXTENSIONS: Record<MediaMimeType, readonly string[]> = {
  "image/jpeg": ["jpg", "jpeg"],
  "image/png": ["png"],
  "image/webp": ["webp"],
  "image/avif": ["avif"],
  "application/pdf": ["pdf"],
};

/** Smaller copies of an image, made in the browser. Only these widths are accepted. */
export const MEDIA_VARIANT_WIDTHS = [480, 960, 1600] as const;
export const MediaVariantWidthSchema = z.literal(MEDIA_VARIANT_WIDTHS);
export type MediaVariantWidth = z.infer<typeof MediaVariantWidthSchema>;

/** The copies worth making for an image this wide: each fixed width narrower than it (never upscaled). */
export const variantWidthsFor = (width: number): MediaVariantWidth[] =>
  MEDIA_VARIANT_WIDTHS.filter((w) => w < width);

/** The height of a copy scaled down to `toWidth`, keeping the ratio; at least 1 px. */
export const scaledHeight = (width: number, height: number, toWidth: number): number =>
  Math.max(1, Math.round((height * toWidth) / width));

/** `media/2026/11/<ulid>.webp` → `media/2026/11/<ulid>-480.webp`: a copy is stored next to its original. */
export function variantKey(key: string, width: MediaVariantWidth): string {
  const dot = key.lastIndexOf(".");
  return `${key.slice(0, dot)}-${width}${key.slice(dot)}`;
}

// Letters, digits, space and `._()-` only; no leading dot. Keeps Content-Disposition safe.
const FILENAME_PATTERN = /^(?!\.)[\p{L}\p{N} ._()-]+$/u;
const KEY_PATTERN = /^[a-z0-9][a-z0-9/._-]*$/;

export const MediaAltSchema = z.object({ locale: LocaleSchema, alt: requiredText(250) });

export const MediaSchema = z.object({
  id: IdSchema,
  /** Storage object key, chosen by the server. */
  key: z
    .string()
    .max(300)
    .regex(KEY_PATTERN, "Invalid key")
    .refine((k) => !k.includes(".."), "Invalid key"),
  filename: requiredText(200).regex(FILENAME_PATTERN, "Invalid file name"),
  mimeType: MediaMimeTypeSchema,
  size: z.number().int().min(1).max(MAX_MEDIA_BYTES),
  width: z.number().int().min(1).max(MEDIA_MAX_PIXELS).nullable(),
  height: z.number().int().min(1).max(MEDIA_MAX_PIXELS).nullable(),
  /** Widths of the stored smaller copies, ascending. */
  variants: z.array(MediaVariantWidthSchema).max(MEDIA_VARIANT_WIDTHS.length),
  alt: perLocale(MediaAltSchema),
  uploadedBy: IdSchema,
  createdAt: DateTimeSchema,
});
export type Media = z.infer<typeof MediaSchema>;

const extensionOf = (filename: string) => filename.toLowerCase().split(".").pop() ?? "";

/**
 * Metadata sent with an upload. The server checks the bytes match `mimeType` and `size`.
 * Images need their pixel size (for `<img width height>`); PDFs have none.
 */
export const CreateMediaInputSchema = MediaSchema.pick({
  filename: true,
  mimeType: true,
  size: true,
})
  .extend({
    width: MediaSchema.shape.width.optional(),
    height: MediaSchema.shape.height.optional(),
    alt: perLocale(MediaAltSchema).default([]),
  })
  .refine((m) => m.size <= MEDIA_MAX_BYTES[m.mimeType], { message: "File too large", path: ["size"] })
  .refine((m) => MEDIA_EXTENSIONS[m.mimeType].includes(extensionOf(m.filename)), {
    message: "File name extension does not match the type",
    path: ["filename"],
  })
  .refine(
    (m) => (m.mimeType === "application/pdf" ? m.width == null && m.height == null : !!m.width && !!m.height),
    {
      message: "Images need width and height; PDFs have none",
      path: ["width"],
    },
  );
export type CreateMediaInput = z.infer<typeof CreateMediaInputSchema>;

/** Upload query: `?meta=<JSON of CreateMediaInput>`. The file bytes are the raw request body. */
export const MediaUploadQuerySchema = z.object({
  meta: z
    .string()
    .max(4000)
    .transform((s, ctx) => {
      try {
        return JSON.parse(s) as unknown;
      } catch {
        ctx.issues.push({ code: "custom", message: "Invalid JSON", input: "" });
        return z.NEVER;
      }
    })
    .pipe(CreateMediaInputSchema),
});

/** Route params of `PUT /media/:id/variants/:width`. */
export const MediaVariantParamSchema = z.object({
  id: IdSchema,
  width: z.coerce.number().pipe(MediaVariantWidthSchema),
});

export const MediaListQuerySchema = PaginationQuerySchema.extend({
  cursor: IdSchema.optional(),
  /** Part of the file name or of an alt text (any language). */
  search: z.string().trim().min(1).max(100).optional(),
});
export type MediaListQuery = z.infer<typeof MediaListQuerySchema>;

/** `filename`: the name people and the AI find the file by; left out = unchanged. */
export const UpdateMediaInputSchema = MediaSchema.pick({ alt: true }).extend({
  filename: MediaSchema.shape.filename.optional(),
});
export type UpdateMediaInput = z.infer<typeof UpdateMediaInputSchema>;

/** Where a photo is used, for the delete confirm. At most `MEDIA_USAGE_NAMES + 1` names per list. */
export const MEDIA_USAGE_NAMES = 5;
const UsedInSchema = z.object({ id: IdSchema, title: z.string() });
export const MediaUsageSchema = z.object({
  posts: z.array(UsedInSchema),
  pages: z.array(UsedInSchema),
  /** Lists of the live website. */
  lists: z.array(UsedInSchema),
  /** In the home page design (draft or live). */
  look: z.boolean(),
});
export type MediaUsage = z.infer<typeof MediaUsageSchema>;

/** The photos a picker shows at once: `?ids=<id>,<id>`. */
export const MEDIA_USES_MAX = 24;
export const MediaUsesQuerySchema = z.object({
  ids: z
    .string()
    .max(1000)
    .transform((s) => s.split(","))
    .pipe(z.array(IdSchema).min(1).max(MEDIA_USES_MAX)),
});
/** By photo id: the names of what shows it, on the website or in the test preview. No entry = not used. */
export type MediaUses = Record<string, string[]>;
