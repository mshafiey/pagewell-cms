import { z } from "zod";
import { DateTimeSchema, IdSchema, LocaleSchema, perLocale, requiredText } from "./common.js";
import { MEDIA_IMAGE_MAX_BYTES, MEDIA_MIME_TYPES, MEDIA_VARIANT_WIDTHS } from "./media-files.js";
import { PaginationQuerySchema } from "./pagination.js";

export * from "./media-files.js";

export const MediaMimeTypeSchema = z.enum(MEDIA_MIME_TYPES);
export type MediaMimeType = z.infer<typeof MediaMimeTypeSchema>;

export const MAX_MEDIA_BYTES = 10 * 1024 * 1024;
/** Largest width or height of an image, in pixels. */
export const MEDIA_MAX_PIXELS = 20_000;

/** Max size per type. Images are re-encoded in the browser first, so they stay small. */
export const MEDIA_MAX_BYTES: Record<MediaMimeType, number> = {
  "image/jpeg": MEDIA_IMAGE_MAX_BYTES,
  "image/png": MEDIA_IMAGE_MAX_BYTES,
  "image/webp": MEDIA_IMAGE_MAX_BYTES,
  "image/avif": MEDIA_IMAGE_MAX_BYTES,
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

export const MediaVariantWidthSchema = z.literal(MEDIA_VARIANT_WIDTHS);

// Letters, digits, space and `._()-` only; no leading dot. Keeps Content-Disposition safe.
const FILENAME_PATTERN = /^(?!\.)[\p{L}\p{N} ._()-]+$/u;

/**
 * A file name the library takes. Phones, browsers and image tools name photos with `:`, `+`, `,` or `%`;
 * each becomes `-`, so the upload is not refused for its name.
 */
export function cleanFilename(name: string): string {
  const cleaned = name
    .normalize("NFC")
    .slice(-200)
    .replace(/[^\p{L}\p{N} ._()-]/gu, "-")
    .replace(/^[ .]+/, "");
  return cleaned || "file";
}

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

/** The most uses given per photo. */
export const MEDIA_USAGE_NAMES = 5;

/** The photos a picker shows at once: `?ids=<id>,<id>`. */
export const MEDIA_USES_MAX = 24;
export const MediaUsesQuerySchema = z.object({
  ids: z
    .string()
    .max(1000)
    .transform((s) => s.split(","))
    .pipe(z.array(IdSchema).min(1).max(MEDIA_USES_MAX)),
});
/**
 * One thing that shows a photo. `site`: the logo, or the test preview of the website; it has no id. `item`: an entry of
 * an app, by its address.
 */
export type MediaUse = { kind: "post" | "page" | "list" | "item" | "site"; id: string | null; name: string };
/** By photo id: what shows it, on the website or in the test preview. No entry = not used. */
export type MediaUses = Record<string, MediaUse[]>;
