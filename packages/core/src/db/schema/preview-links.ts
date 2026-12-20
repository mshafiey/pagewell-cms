import { index, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";
import { createdAt, id } from "./columns.js";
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
    locale: text("locale").notNull(),
    createdBy: text("created_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    expiresAt: text("expires_at").notNull(),
  },
  (t) => [
    uniqueIndex("preview_links_token").on(t.tokenHash),
    index("preview_links_target").on(t.kind, t.targetId, t.expiresAt),
  ],
);
