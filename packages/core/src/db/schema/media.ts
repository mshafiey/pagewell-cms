import type { MediaMimeType, MediaVariantWidth } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns.js";
import { users } from "./users.js";

export const media = sqliteTable(
  "media",
  {
    id: id(),
    /** `Storage` key, chosen by the server. */
    key: text("key").notNull().unique(),
    filename: text("filename").notNull(),
    mimeType: text("mime_type").$type<MediaMimeType>().notNull(),
    size: integer("size").notNull(),
    width: integer("width"),
    height: integer("height"),
    /** Widths of the smaller copies stored next to the original (`<key base>-<width>.<ext>`). */
    variants: text("variants", { mode: "json" }).$type<MediaVariantWidth[]>().notNull().default(sql`'[]'`),
    uploadedBy: text("uploaded_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    /** SHA-256 (hex) of the file, set for AI uploads: the same bytes again give the existing row. */
    contentHash: text("content_hash"),
    /** Soft delete: hidden at once, files removed by a later job. */
    deletedAt: text("deleted_at"),
    /** Bytes of all the stored copies together, for the quota (ADR 0107). */
    variantBytes: integer("variant_bytes").notNull().default(0),
  },
  (t) => [
    index("media_list").on(t.createdAt, t.id),
    index("media_deleted").on(t.deletedAt),
    index("media_content_hash").on(t.contentHash),
  ],
);

/** Alt text per locale. */
export const mediaTranslations = sqliteTable(
  "media_translations",
  {
    mediaId: text("media_id")
      .notNull()
      .references(() => media.id, { onDelete: "cascade" }),
    locale: text("locale").notNull(),
    alt: text("alt").notNull(),
  },
  (t) => [primaryKey({ columns: [t.mediaId, t.locale] })],
);
