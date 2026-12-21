import type { Locale } from "@pagewell/schemas";
import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, flag, id } from "./columns.js";
import { users } from "./users.js";

/**
 * Guest preview links: one secret link to one draft post, page or plugin item (ADR 0041). Only the SHA-256 of the
 * secret is kept, so a copy of the database opens no draft. The target has no foreign key (a post, a page or
 * an item): a link whose draft is gone, published or trashed simply finds nothing.
 */
export const previewLinks = sqliteTable(
  "preview_links",
  {
    id: id(),
    tokenHash: text("token_hash").notNull(),
    kind: text("kind", { enum: ["post", "page", "item"] }).notNull(),
    targetId: text("target_id").notNull(),
    locale: text("locale").$type<Locale>().notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    expiresAt: text("expires_at").notNull(),
    /** The guest may send one answer (ADR 0061); the link ends with it. */
    asksAnswer: flag("asks_answer"),
  },
  (t) => [
    uniqueIndex("preview_links_token").on(t.tokenHash),
    index("preview_links_target").on(t.kind, t.targetId, t.expiresAt),
  ],
);

/**
 * The one answer a guest sent through an answer link (ADR 0061). It outlives the link, which ends with the
 * answer, a publish or a revoke. `link_id` is unique: a link can never record a second answer.
 */
export const guestAnswers = sqliteTable(
  "guest_answers",
  {
    id: id(),
    linkId: text("link_id").notNull(),
    kind: text("kind", { enum: ["post", "page", "item"] }).notNull(),
    targetId: text("target_id").notNull(),
    locale: text("locale").$type<Locale>().notNull(),
    askedBy: text("asked_by")
      .notNull()
      .references(() => users.id),
    decision: text("decision", { enum: ["approve", "changes"] }).notNull(),
    note: text("note"),
    answeredAt: text("answered_at").notNull(),
  },
  (t) => [
    uniqueIndex("guest_answers_link").on(t.linkId),
    index("guest_answers_target").on(t.kind, t.targetId, t.answeredAt),
  ],
);
