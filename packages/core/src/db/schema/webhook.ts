import { sql } from "drizzle-orm";
import { check, index, integer, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { id } from "./columns.js";

/**
 * The site's one outgoing webhook (ADR 0063): one row (id = 1) while the owner has set it. The signing
 * secret is kept only encrypted with a key made from the server secret.
 */
export const webhook = sqliteTable(
  "webhook",
  {
    id: integer("id").primaryKey(),
    url: text("url").notNull(),
    secretEnc: text("secret_enc").notNull(),
    updatedAt: text("updated_at").notNull(),
    updatedBy: text("updated_by").notNull(),
  },
  (t) => [check("webhook_single_row", sql`${t.id} = 1`)],
);

/** Changes waiting to be sent. Ids are ULIDs, so their order is the order the changes happened. */
export const webhookOutbox = sqliteTable(
  "webhook_outbox",
  {
    id: id(),
    event: text("event", { enum: ["published", "updated", "unpublished"] }).notNull(),
    type: text("type").notNull(),
    targetId: text("target_id").notNull(),
    at: text("at").notNull(),
    attempts: integer("attempts").notNull().default(0),
    nextAt: text("next_at").notNull(),
  },
  (t) => [index("webhook_outbox_due").on(t.nextAt)],
);
