import { AI_NOTE_STATUSES, AI_NOTE_TARGET_TYPES, type BusinessProfile } from "@pagewell/schemas";
import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { createdAt, id, json } from "./columns.js";

/**
 * Business and voice: one row (id = 1) with the live profile people approved and at most one
 * AI draft. The AI writes only `draft`; a person copies it to `live` (`BusinessProfileSchema`).
 */
export const businessProfile = sqliteTable(
  "business_profile",
  {
    id: integer("id").primaryKey(),
    live: json<BusinessProfile>("live").notNull(),
    liveUpdatedAt: text("live_updated_at"),
    liveUpdatedBy: text("live_updated_by"),
    draft: json<BusinessProfile>("draft"),
    draftUpdatedAt: text("draft_updated_at"),
    draftUpdatedBy: text("draft_updated_by"),
  },
  (t) => [check("business_profile_single_row", sql`${t.id} = 1`)],
);

/** Notes for the owner's AI: people write them, the AI lists open ones and marks them done. */
export const aiNotes = sqliteTable(
  "ai_notes",
  {
    id: id(),
    text: text("text").notNull(),
    targetType: text("target_type", { enum: AI_NOTE_TARGET_TYPES }).notNull(),
    targetId: text("target_id"),
    status: text("status", { enum: AI_NOTE_STATUSES }).notNull().default("open"),
    createdBy: text("created_by"),
    createdAt: createdAt(),
    doneAt: text("done_at"),
    doneBy: text("done_by"),
  },
  (t) => [index("ai_notes_status_created").on(t.status, t.createdAt)],
);
